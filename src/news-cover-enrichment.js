/**
 * Re-attach the current, story-specific cover inventory to cached news feeds.
 * KV feed snapshots can outlive cover generation; never trust their stale
 * cover_url when the current inventory says the image is missing, duplicated,
 * generic, or belongs to another story.
 */
export function enrichNewsCoverItems(items, kapaklar, kapakSec, kapakMetinleri = {}) {
  const list = Array.isArray(items) ? items : [];
  return list.map((item) => {
    const coverUrl = typeof kapakSec === "function" ? kapakSec(item, kapaklar) : "";
    const coverKind = kapaklar?.get?.(item.slug) || "";
    const coverCredit = coverKind === "grafik" && coverUrl
      ? "BTMEDYA özgün editoryal grafik · gerçek fotoğraf değildir"
      : item.cover_credit || item.archive_note || "";
    return {
      ...item,
      // Do not fall back to a rejected stale URL: that would reintroduce a
      // duplicate or generic image after kapakSec deliberately removed it.
      cover_url: coverUrl || "",
      kapak_turu: coverKind,
      cover_credit: coverCredit,
      ...(kapakMetinleri?.[item.slug] ? { kapak_metni: kapakMetinleri[item.slug] } : {}),
    };
  });
}
