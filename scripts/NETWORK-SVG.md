# Eksport kartograficzny sieci SVG

W aplikacji: **Import / Eksport → Eksport sieci SVG**. Eksport jest wektorowy
i nie modyfikuje zapisanych linii, przystanków ani potoków. Wspólne krawędzie
dróg przedstawia za pomocą równoległych pasów kolorów, rzeczywiste kierunki
jednokierunkowe mają strzałki. Wspólne przystanki mają łączony znak. Nazwy
przystanków z projektu są pierwszym wyborem (brakujące nazwy są uzupełniane
na kopii projektu, o ile dostępne są dane OSM). Przystanki o tej samej nazwie
w odległości do ok. 70 m mogą korzystać ze wspólnej etykiety, zachowując znaki
każdego fizycznego przystanku.

Rozmieszczenie nazw wykorzystuje indeks zajętych prostokątów, priorytet węzłów
i końcówek, łamanie długich nazw oraz cienkie odnośniki. Nie wymusza
nakładających się etykiet. W ekstremalnie gęstych miejscach nazwę przenosi
do wykazu odnośników. Ostateczne metryki mogą minimalnie różnić się między
programami przy zastąpieniu fontu Bahnschrift Condensed (SVG nie osadza fontu). Każda kategoria podkładu,
linie, nazwy, przystanki, odnośniki i wykaz linii to osobna warstwa w Inkscape.
Krańcówki mają białą ramkę z kolorowymi numerami wyłącznie linii kończących trasę; są osobną warstwą, z odnośnikami i ochroną przed kolizjami.
Eksport zawiera orientacyjną skalę i kierunek północny; nie jest schematem
rozkładu ani mapą wysokościową.

## Podkład

Drogi i zabudowa (uproszczone obrysy / mozaika zabudowy) korzystają z już
wczytanego pliku `data/walbrzych/osm.geojson`. Lasy, wody, zieleń,
obszary zabudowane i kolej z dodatkowego importu OSM PBF:

```sh
python3 scripts/import-walbrzych-topography.py /ścieżka/do/pliku.osm.pbf
```

Skrypt korzysta z granic powiatów w `data/walbrzych/admin-boundaries.geojson`,
wycina ich prostokąt z niewielkim marginesem i zapisuje osobny
`data/walbrzych/topography.geojson`. Nie zmienia danych ludności,
zatrudnienia, modelu podróży ani sieci. Wymaga pyosmium i osmium-tool,
tak jak dotychczasowe importy. Jeżeli PBF obejmuje już odpowiedni region,
można dodać `--regional`. Można użyć `--bbox lon_min,lat_min,lon_max,lat_max`
zamiast automatycznych granic. Pełny import `import-walbrzych-pbf.py` również
buduje od teraz dodatkowy podkład. Bez niego eksport nadal działa na
dotychczasowym podkładzie, a komunikat wyjaśnia brak warstw.

## Testy

```sh
node tests/test_network_svg.cjs
```
