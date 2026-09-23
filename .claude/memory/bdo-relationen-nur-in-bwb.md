---
name: bdo-relationen-nur-in-bwb
description: Gemessen im BDO-TL0-Bestand — wbf hat null Relationen, dibs nur Etymologie, family ist überall leer; der Graph ist praktisch ein BWB-Werkzeug
metadata:
  type: project
---

Gemessen am 2026-09-11 über alle 151.951 Dateien in
`~/Nextcloud/BAdW/Wörterbuchdaten/bdo-tl0/`:

| Wörterbuch | Dateien | compound | derivative | family | etym mit ref |
|---|---:|---:|---:|---:|---:|
| wbf  | 73.950 | 0 | 0 | 0 | **0** |
| dibs | 42.507 | 0 | 0 | 0 | 6.779 |
| bwb  | 34.494 | 3.411 | 1.316 | **0** | 3.979 |

**wbf — fast die Hälfte des Bestands — ergibt überhaupt keinen Graphen.**
dibs nur Etymologie-Kanten. `family` ist im gesamten Bestand leer, der
Relationstyp existiert also nur auf dem Papier.

Ganzes bwb ergibt 30.513 Knoten / 30.853 Kanten / 3,8 MB JSON, davon 96 %
aufgelöst (eigener Artikel vorhanden). Über einen einzelnen Buchstaben kehrt
sich das um — Verweise zeigen über die Buchstabengrenze hinaus.

**Why:** Ohne diese Zahl wählt jemand 73.950 wbf-Artikel und bekommt einen
leeren Graphen, ohne zu erfahren warum. Die Zahl steht in keiner Dokumentation
und ist aus dem Code nicht ableitbar — sie kommt aus einer Messung über die
Daten.

**How to apply:** Der Datenbank-Baum zeigt je Ebene „Artikel · mit Relationen"
und graut leere Wörterbücher aus; das speist sich aus `relation_count` im
Index-Cache, den `tools/reindex.py` füllt. Wer den Reindex mit
`--ohne-zaehlung` laufen lässt, verliert genau diese Warnung. Siehe
[[dictgraph-datenbank-offene-schritte]].
