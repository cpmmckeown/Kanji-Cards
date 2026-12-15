# Kanji packs

A pack is a JSON file. To add one, open the app, click **Import pack (.json)** and pick the file.
Imported packs are saved in your browser, so you only import each one once. If you import a file
with the same `id` again, it replaces the old version and keeps your scores.

`packs/template.json` is a two-card starting point you can copy.

## Shape

```json
{
  "id": "jlpt-n4",
  "name": "JLPT N4",
  "description": "Optional short line shown on the home screen.",
  "version": 1,
  "cards": [
    {
      "kanji": "食",
      "on":  ["ショク"],
      "kun": ["た.べる", "く.う"],
      "meanings": ["to eat", "food"],
      "accept": [],
      "examples": [
        { "jp": "朝ご飯を食べます。", "reading": "あさごはんをたべます。", "en": "I eat breakfast." }
      ]
    }
  ]
}
```

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Unique, never change it — scores are stored against it. `jlpt-n5` is taken by the built-in pack. |
| `name` | yes | |
| `cards[].kanji` | yes | Single kanji (or a word — it just has to be unique within the pack). |
| `cards[].on` | one of on/kun | On'yomi in **katakana**. |
| `cards[].kun` | one of on/kun | Kun'yomi in **hiragana**. Put a `.` before the okurigana (`た.べる`): both `たべる` and `た` will be accepted. A leading/trailing `-` marks prefix/suffix readings and is ignored when checking. |
| `cards[].meanings` | no | English meanings. |
| `cards[].accept` | no | Extra answers that count as correct but aren't shown, e.g. sound changes like `びゃく` for 百. |
| `cards[].examples` | no | Any number of `{ jp, reading, en }`. The kanji is highlighted automatically in `jp`. |

## Answer checking

Typed answers can be hiragana, katakana or romaji (`taberu`, `juu`, `jū`, `onna`, `kin'you` all work).
A typed `ō` matches either spelling, おう or おお, so `jō` and `ōkii` are both fine.
An answer is correct if it matches **any** on, kun (full or stem) or `accept` entry exactly.
