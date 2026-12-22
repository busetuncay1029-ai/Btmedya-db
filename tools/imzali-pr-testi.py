#!/usr/bin/env python3
"""Imzali otomasyon PR aksiyonunun dar gerileme kapilarini denetler."""

from __future__ import annotations

import importlib.util
import os
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch


AKSIYON = Path(__file__).resolve().parents[1] / ".github/actions/imzali-pr/imzali_pr.py"


def aksiyonu_yukle():
    ortam = {
        "GITHUB_REPOSITORY": "busetuncay1029-ai/Btmedya-db",
        "GH_TOKEN": "test-token",
        "DAL": "automation/test",
        "YOLLAR": "public/test.txt",
        "MESAJ": "chore: test",
        "PR_BASLIK": "chore: test",
        "PR_GOVDE": "test",
    }
    with patch.dict(os.environ, ortam, clear=False):
        ozellikler = importlib.util.spec_from_file_location("imzali_pr", AKSIYON)
        modul = importlib.util.module_from_spec(ozellikler)
        ozellikler.loader.exec_module(modul)
        return modul


class ImzaliPrTestleri(unittest.TestCase):
    def test_guncel_acik_pr_baslik_ve_govdesini_gunceller(self):
        modul = aksiyonu_yukle()
        cagri = []

        def sahte_istek(yontem, url, govde=None):
            cagri.append((yontem, url, govde))
            if yontem == "GET":
                return 200, [{"number": 42}]
            return 200, {}

        with patch.object(modul, "istek", side_effect=sahte_istek):
            modul.pr_ac()

        self.assertEqual(cagri[0][0], "GET")
        self.assertIn("head=busetuncay1029-ai%3Aautomation%2Ftest", cagri[0][1])
        self.assertEqual(cagri[1][0], "PATCH")
        self.assertEqual(cagri[1][2]["title"], "chore: test")

    def test_degisiklik_raporu_silinen_ve_eklenen_yollari_dogru_sinirlar(self):
        modul = aksiyonu_yukle()
        ham = " M public/test.txt\0A  public/yeni.txt\0D  public/silinen.txt\0"
        sonuc = subprocess.CompletedProcess([], 0, ham.encode(), b"")
        with patch("subprocess.run", return_value=sonuc):
            eklenen, silinen = modul.degisenler()

        self.assertIn("public/test.txt", eklenen)
        self.assertIn("public/yeni.txt", eklenen)
        self.assertIn("public/silinen.txt", silinen)


if __name__ == "__main__":
    unittest.main()
