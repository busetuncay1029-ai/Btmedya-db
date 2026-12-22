#!/usr/bin/env python3
"""Otomasyon çıktısını imzalı commit ile bir dala yazar ve PR açar.

Neden: depo kural seti her dalda imzalı commit istiyor. Actions koşucusunda
`git commit` + `git push` imzasız commit üretir ve push reddedilir (11 Ekim:
haber kapak otomasyonu, Hero Video Quality). GitHub GraphQL
`createCommitOnBranch` ile yazılan commit'i GitHub kendisi imzalar, yani
kural setine bypass eklemeden ya da kuralı gevşetmeden aynı akış çalışır.

Ortam: GH_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL, GITHUB_GRAPHQL_URL,
DAL, YOLLAR (boşlukla ayrılmış), MESAJ, PR_BASLIK, PR_GOVDE.
Yalnız stdlib; token değeri hiçbir çıktıya yazılmaz.
"""
from __future__ import annotations

import base64
import json
import os
import shlex
import subprocess
import sys
import urllib.error
import urllib.request
import urllib.parse
import time

API = os.environ.get("GITHUB_API_URL", "https://api.github.com")
GRAPHQL = os.environ.get("GITHUB_GRAPHQL_URL", "https://api.github.com/graphql")
REPO = os.environ["GITHUB_REPOSITORY"]
TOKEN = os.environ["GH_TOKEN"]
DAL = os.environ["DAL"]
YOLLAR = shlex.split(os.environ["YOLLAR"])
MESAJ = os.environ.get("MESAJ", "chore: otomasyon çıktısı")
PR_BASLIK = os.environ.get("PR_BASLIK", MESAJ)
PR_GOVDE = os.environ.get("PR_GOVDE", "")
# GraphQL istek gövdesi base64 ile ~%33 büyür; tek commit'i 20 MB ham veride
# tutmak isteği güvenli sınırın altında bırakır. Fazlası ardışık commit olur.
PARCA_BAYT = 20 * 1024 * 1024


def istek(yontem: str, url: str, govde: dict | None = None) -> tuple[int, dict]:
    veri = None if govde is None else json.dumps(govde).encode()
    headers = {
        "Authorization": "Bearer " + TOKEN,
        "Accept": "application/vnd.github+json",
        "Content-Type": "application/json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    # GitHub GraphQL ve ara ağ katmanları zaman zaman 408/429/499/5xx
    # döndürebilir. İmzalı commit isteği beklenen branch head'ine bağlıdır;
    # bu nedenle geçici yanıtlar sınırlı exponential backoff ile yeniden denenir.
    for deneme in range(5):
        req = urllib.request.Request(url, data=veri, method=yontem, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=120) as yanit:
                ham = yanit.read()
                return yanit.status, json.loads(ham) if ham else {}
        except urllib.error.HTTPError as hata:
            ham = hata.read().decode("utf-8", "replace")[:800]
            try:
                govde_json = json.loads(ham) if ham else {}
            except ValueError:
                govde_json = {"message": ham}
            if hata.code in (408, 425, 429, 499, 500, 502, 503, 504) and deneme < 4:
                time.sleep(2 ** deneme)
                continue
            return hata.code, govde_json
        except (TimeoutError, urllib.error.URLError) as hata:
            if deneme < 3:
                time.sleep(2 ** deneme)
                continue
            return 599, {"message": str(hata)}
    return 599, {"message": "GitHub API yeniden deneme sınırı aşıldı"}


def degisenler() -> tuple[list[str], list[str]]:
    cikti = subprocess.run(
        ["git", "status", "--porcelain=v1", "-z", "--untracked-files=all", "--", *YOLLAR],
        check=True, capture_output=True,
    ).stdout.decode()
    eklenen, silinen = [], []
    parcalar = cikti.split("\0")
    i = 0
    while i < len(parcalar):
        kayit = parcalar[i]
        i += 1
        if not kayit:
            continue
        durum, yol = kayit[:2], kayit[3:]
        if "R" in durum or "C" in durum:
            eski = parcalar[i]
            i += 1
            if "R" in durum:
                silinen.append(eski)
        (silinen if "D" in durum else eklenen).append(yol)
    return eklenen, silinen


def dal_hazirla(taban: str) -> None:
    # Dal her turda main'in o anki ucundan yeniden başlar (eski `--force` push
    # davranışı); açık PR aynı dala bağlı kalır.
    kod, yanit = istek("PATCH", f"{API}/repos/{REPO}/git/refs/heads/{DAL}", {"sha": taban, "force": True})
    if kod == 200:
        return
    kod, yanit = istek("POST", f"{API}/repos/{REPO}/git/refs", {"ref": f"refs/heads/{DAL}", "sha": taban})
    if kod != 201:
        sys.exit(f"::error::{DAL} dalı hazırlanamadı (HTTP {kod}): {yanit.get('message', '')}. "
                 "Depo kural seti dal oluşturmayı engelliyorsa automation/** dallarını oluşturma kuralından hariç tutun.")


def dal_head() -> str:
    kod, yanit = istek("GET", f"{API}/repos/{REPO}/git/ref/heads/{DAL}")
    sha = yanit.get("object", {}).get("sha")
    if kod != 200 or not sha:
        sys.exit(f"::error::{DAL} dalının güncel ucu okunamadı (HTTP {kod}): {yanit.get('message', '')}")
    return sha


def commit_at(onceki: str, eklenen: list[str], silinen: list[str], baslik: str) -> str:
    sorgu = """mutation($girdi: CreateCommitOnBranchInput!) {
      createCommitOnBranch(input: $girdi) { commit { oid url } } }"""
    girdi = {
        "branch": {"repositoryNameWithOwner": REPO, "branchName": DAL},
        "message": {"headline": baslik},
        "expectedHeadOid": onceki,
        "fileChanges": {
            "additions": [{"path": y, "contents": base64.b64encode(open(y, "rb").read()).decode()} for y in eklenen],
            "deletions": [{"path": y} for y in silinen],
        },
    }
    kod, yanit = istek("POST", GRAPHQL, {"query": sorgu, "variables": {"girdi": girdi}})
    commit = ((yanit.get("data") or {}).get("createCommitOnBranch") or {}).get("commit")
    if kod != 200 or not commit:
        # Eski bir kuyruğa alınmış run, Actions concurrency grubuna rağmen
        # aynı otomasyon dalını yeniden yazmış olabilir. Branch head'i bir kez
        # okuyup aynı imzalı commit'i güncel uçtan tekrar dene.
        hata_metni = "; ".join(h.get("message", "") for h in yanit.get("errors", []))
        if "expected" in hata_metni.lower() or "head" in hata_metni.lower():
            girdi["expectedHeadOid"] = dal_head()
            kod, yanit = istek("POST", GRAPHQL, {"query": sorgu, "variables": {"girdi": girdi}})
            commit = ((yanit.get("data") or {}).get("createCommitOnBranch") or {}).get("commit")
    if kod != 200 or not commit:
        hatalar = "; ".join(h.get("message", "") for h in yanit.get("errors", [])) or yanit.get("message", "")
        sys.exit(f"::error::İmzalı commit yazılamadı (HTTP {kod}): {hatalar}")
    print(f"İmzalı commit: {commit['oid'][:12]} ({len(eklenen)} dosya, {len(silinen)} silme)")
    return commit["oid"]


def pr_ac() -> None:
    sahip = REPO.split("/")[0]
    sorgu = urllib.parse.urlencode({
        "state": "open",
        "base": "main",
        "head": f"{sahip}:{DAL}",
    })
    kod, acik = istek("GET", f"{API}/repos/{REPO}/pulls?{sorgu}")
    if kod == 200 and acik:
        pr = acik[0]
        kod_guncelleme, _ = istek("PATCH", f"{API}/repos/{REPO}/pulls/{pr['number']}",
                                  {"title": PR_BASLIK, "body": PR_GOVDE})
        if kod_guncelleme == 200:
            print(f"Açık PR #{pr['number']} güncellendi.")
        else:
            print(f"::warning::Açık PR #{pr['number']} güncellenemedi (HTTP {kod_guncelleme}); "
                  "Yeni imzalı commit dala yazıldı.")
        return
    kod, yanit = istek("POST", f"{API}/repos/{REPO}/pulls",
                       {"title": PR_BASLIK, "head": DAL, "base": "main", "body": PR_GOVDE})
    if kod == 201:
        print(f"PR açıldı: #{yanit['number']}")
    else:
        print(f"::warning::PR açılamadı (HTTP {kod}: {yanit.get('message', '')}); "
              f"Actions'ın PR açma izni kapalı olabilir. Çıktı {DAL} dalında hazır.")


def main() -> None:
    eklenen, silinen = degisenler()
    if not eklenen and not silinen:
        print("Yazılacak değişiklik yok; akış güncel.")
        return
    try:
        subprocess.run(["git", "fetch", "--quiet", "origin", "main"], check=True, capture_output=True)
        taban = subprocess.run(
            ["git", "rev-parse", "origin/main"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()
    except subprocess.CalledProcessError:
        taban = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()
    dal_hazirla(taban)
    parcalar, parca, boyut = [], [], 0
    for yol in eklenen:
        b = os.path.getsize(yol)
        if parca and boyut + b > PARCA_BAYT:
            parcalar.append(parca)
            parca, boyut = [], 0
        parca.append(yol)
        boyut += b
    parcalar.append(parca)
    ucu = dal_head()
    for no, p in enumerate(parcalar, 1):
        baslik = MESAJ if len(parcalar) == 1 else f"{MESAJ} ({no}/{len(parcalar)})"
        ucu = commit_at(ucu, p, silinen if no == 1 else [], baslik)
    pr_ac()


if __name__ == "__main__":
    main()
