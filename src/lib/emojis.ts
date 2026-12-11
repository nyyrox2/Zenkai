/** Animated emojis. Stored in messages as a short token (":noto-1f602:" / ":7tv-<id>:"), never as a link. */
export const EMO = /:(noto|7tv)-([0-9A-Za-z_]+):/g

/** Google Noto Emoji animated set (Apache-2.0 / CC BY 4.0), served by Google Fonts' CDN. */
export const NOTO = '1f600 1f603 1f604 1f601 1f606 1f605 1f923 1f602 1f642 1f609 1f60a 1f607 1f970 1f60d 1f929 1f618 1f60b 1f61c 1f92a 1f911 1f917 1f92d 1f914 1f910 1f928 1f610 1f611 1f636 1f60f 1f612 1f644 1f62c 1f925 1f60c 1f614 1f62a 1f924 1f634 1f637 1f912 1f915 1f922 1f92e 1f927 1f975 1f976 1f974 1f635 1f92f 1f920 1f973 1f60e 1f913 1f9d0 1f615 1f61f 1f641 1f62e 1f62f 1f632 1f633 1f97a 1f979 1f626 1f627 1f628 1f630 1f625 1f622 1f62d 1f631 1f616 1f623 1f61e 1f613 1f629 1f62b 1f971 1f624 1f621 1f620 1f92c 1f608 1f47f 1f480 1f5ff 1fae0 1fae1 1f4a9 1f921 1f47b 1f47d 1f916 2764_fe0f 1faf6 1f525 1f4af 2728 1f44d 1f44e 1f44f 1f64f 1f4aa 1f440 1f37f 1f389 1f3b6'.split(' ')

export const emojiUrl = (kind: string, id: string) =>
  kind === 'noto' ? `https://fonts.gstatic.com/s/e/notoemoji/latest/${id}/512.webp` : `https://cdn.7tv.app/emote/${id}/2x.webp`

export type MemeEmote = { id: string; name: string }
let memes: Promise<MemeEmote[]> | null = null
/** 7TV global emote set (animated meme emotes), fetched once per visit. */
export function loadMemes(): Promise<MemeEmote[]> {
  memes ??= fetch('https://7tv.io/v3/emote-sets/global')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((j: { emotes?: { id: string; name: string }[] }) => (j.emotes ?? []).map((e) => ({ id: e.id, name: e.name })))
    .catch((e) => { memes = null; throw e })
  return memes
}
