# Import Wałbrzycha

Preferowany lokalny import PBF, bez Overpass:
```sh
sudo apt install osmium-tool python3-pyosmium curl
sh scripts/import-walbrzych-pbf.sh
```
Na dystrybucjach gdzie pakiet nazywa się python3-osmium, użyj go zamiast python3-pyosmium. Ponowne uruchomienie wykorzystuje lokalny PBF; --refresh pobiera nowy plik. Można też uruchomić /usr/bin/python3 scripts/import-walbrzych-pbf.py /ścieżka/do/pliku.osm.pbf. Opcja --boundary pozwala podać własny GeoJSON granicy. Ekstrakcja smart zachowuje kompletne drogi i multipoligony, więc niektóre obiekty mogą wykraczać poza granicę. Relacje nieobsługiwane przez assembler obszarów nie są importowane. Identyfikatory węzłów dróg są zachowane do przyszłego grafu. Wynik atomowo zastępuje data/walbrzych/osm.geojson. Dane © OpenStreetMap contributors, ODbL. Miejsca pracy są potencjalnymi lokalizacjami, nie liczbą etatów.

Awaryjnie: php scripts/import-walbrzych.php (Overpass, cache etapów).
