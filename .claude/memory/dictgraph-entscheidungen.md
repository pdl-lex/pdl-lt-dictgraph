---
name: dictgraph-entscheidungen
description: Vier Entscheidungen der Überarbeitung 2026-09, die sich aus dem Code nicht erschließen — und warum sie so fielen
metadata:
  type: project
---

Überarbeitung 2026-09-11 (Design-Angleichung + Dateiauswahl). Was der Code
zeigt, steht in `CLAUDE.md`; hier stehen die Begründungen, die man später
sonst neu erarbeiten müsste.

**Kein eigener Principal für „graph-taugliche" Daten.** Die Frage stand im
Raum. `auth.resource_grant` hat zwei Achsen — `resource_id` und `max_level` —
und beide beantworten „wer darf was sehen", nicht „welche Daten taugen für
einen Graphen". Ein Principal `graph_tl0` würde die Rechteachse benutzen, um
eine Dateneigenschaft zu kodieren: Sobald ein Wörterbuch TL0 bekommt und
niemand den Grant nachzieht, laufen zwei Wahrheiten auseinander. Die Eignung
steht in den Daten (`source.derivative` mit `form='tl0'`). Eine User-Kennung
wäre erst nötig, wenn dictgraph `bwb-intern` (restricted) zeigen soll — dann
kommt Login dazu, kein Pseudo-Principal.

**Relationstypen werden immer alle gebaut.** Vorher war die Typauswahl Bau-
*und* Anzeigeparameter: Ein mit `family: false` gebauter Graph konnte
Wortfamilien nie zeigen, obwohl das Häkchen weiter angeboten wurde — ein
unerklärlich leeres Ergebnis. Jetzt ist sie reiner Anzeigefilter.

**`min_degree` filtert serverseitig.** Die alte Grenze `maxTotalEdges: 100000`
greift nie (ganz bwb = 30.853 Kanten) und schützte damit nichts. Wirksam ist
die Knotenzahl: bwb hat 30.513 Knoten bei Grad ≥1, aber nur 5.574 bei ≥2.
Ohne serverseitigen Filter lädt der Browser das Zehnfache dessen herunter, was
er zeichnet. `GET /api/graphs/{id}` nimmt `min_degree`, `types`, `max_nodes`
und verweigert zu große Antworten mit 413 statt sie zu schicken.

**Zweisprachig (de/en) trotz einsprachiger Schwester-Werkzeuge.** Bewusst
entschieden, kostet Aufwand: Die aus dictconsistency/sg-predict übernommenen
Bausteine bringen deutsche Festtexte mit, die durch `t.*` ersetzt werden
mussten. Servermeldungen bleiben unübersetzt — sie kennen den konkreten Fall,
den das Frontend nicht kennt.

**Why:** Alle vier sind Abweichungen von der offensichtlichen Lösung; ohne
Begründung sieht jede wie ein Versehen aus.

**How to apply:** Beim Weiterbauen nicht zurückdrehen. Siehe
[[dictgraph-datenbank-offene-schritte]] und [[bdo-relationen-nur-in-bwb]].
