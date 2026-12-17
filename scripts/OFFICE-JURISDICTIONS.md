# Obszary obsługi urzędów

Po aktualizacji kodu, bez ponownego importowania całej sieci OSM:

```sh
python3 scripts/import-admin-boundaries.py data/walbrzych/dolnoslaskie-latest.osm.pbf
```

Skrypt zapisuje `data/walbrzych/admin-boundaries.geojson`, o ile istnieją kompletne geometrie trzech powiatów. Wykorzystuje kody TERYT z relacji OSM. Pełny import PBF również próbuje utworzyć ten plik. Jeśli import granic zawiedzie, symulator jawnie pokazuje brak danych i wykorzystuje odległościowy model zastępczy.

Model restrykcyjny: urząd miasta/gminy, USC, obsługa mieszkańców, starostwo, wydział komunikacji oraz urząd wojewódzki/paszportowy. Wybór jednostki jest przybliżeniem dla symulacji podróży, nie weryfikacją właściwości prawnej dla konkretnej sprawy. Model uwzględnia starostwo powiatu wałbrzyskiego w mieście na prawach powiatu i urzędy gmin rozpoznane po nazwie. Sądy, prokuratury, ZUS, KRUS, US, NFZ i PUP mają miękką preferencję terytorialną i odległości, gdy brak ich faktycznych rejonów obsługi.

Dla znanych obszarów obsługi można opcjonalnie utworzyć lokalny plik `data/walbrzych/office-jurisdictions.json` z mapowaniem identyfikatora obiektu OSM na listę kodów TERYT. Przykład wyłącznie ilustracyjny:

```json
{
  "node/123456": ["0221"],
  "way/123456": ["0219011", "0219022"]
}
```

Zastąp przykładowe identyfikatory rzeczywistymi identyfikatorami urzędów. Jawny obszar ma pierwszeństwo nad klasyfikacją. Można wskazać wiele jednostek; wszystkie kody muszą być obecne w danych granic (kod województwa 02 może wynikać z kodów powiatów).

Testy syntetyczne: `node tests/test_office_territories.cjs`. 
