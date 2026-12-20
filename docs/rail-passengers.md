# Kolej w modelu autobusowym (etap 1)
Źródło: [UTK – wymiana pasażerska](https://dane.utk.gov.pl/sts/przewozy-pasazerskie/wymiana-pasazerska-na-s/22403,Przewozy-pasazerskie.html).
Wymiana to suma wsiadań i wysiadań, a nie liczba unikalnych osób ani macierz OD.

## Import
Na serwerze z checkoutem repozytorium i Pythonem z `openpyxl`:
```sh
curl -fL 'https://dane.utk.gov.pl/download/7/116023/Wymianapasazerskawrazzrankingiemnastrone2024.xlsx' -o /tmp/utk-wymiana-2024.xlsx
python3 scripts/import-rail-stations-utk.py /tmp/utk-wymiana-2024.xlsx
```
Jeśli nagłówki nie zostały rozpoznane, po sprawdzeniu arkusza podaj `--sheet NAZWA --header-row NUMER --name-column LITERA --daily-column LITERA`.
Wybierz kolumnę **dobowej**, nie rocznej wymiany. Przedziały są zachowane, do modelu trafia ich środek. Brak lub konflikt danych nie oznacza zera. Import zapisuje atomowo `data/walbrzych/rail-passengers.json`.
Oryginalny plik UTK 2024 rozpoznawany jest automatycznie: arkusz „Alfabetycznie” (kolumny A i H) zawiera 3041 stacji z wymianą, a arkusz „zatrzania bez wymiany” – 23 stacje z wymianą równą zero. Powtarzające dane arkusze kategorii i ranking są pomijane. Arkusz stacji bez danych nie jest utożsamiany z zerową wymianą. Import przetestowano na oryginalnym pliku (3064 rekordy).

Dane dopasowywane są po znormalizowanej nazwie stacji do obiektów OSM `railway=station/halt`. Jeśli aktualny import OSM nie zawiera stacji, można użyć istniejącego importera PBF lub dodać stację ręcznie w edytorze (nazwa zgodna z UTK i współrzędne). Nie trzeba ponownie pobierać całej mapy, aby ręcznie dodać pojedyncze stacje. Unikaj nazw spoza obszaru projektu.

## Ustawienia i model
**Dane i generatory ruchu → Stacje kolejowe – dane UTK i dojazdy**. Domyślne wartości scenariuszowe: 50% wymiany na podróże z/do obszaru zewnętrznego, 15% udziału KZ w dojazdach lokalnych, zasięg 8 km. Można je zmieniać indywidualnie, jak również skorygować wymianę.
Algorytm bilansuje dobową wymianę zewnętrzną na dwa kierunki, rozdziela według ludności i odległości od stacji oraz według orientacyjnego profilu godzinowego. Nie tworzy relacji, gdy brakuje zaludnionego rejonu w zasięgu. Ręczny udział KZ jest stały, a reszta popytu jest kalibrowana do zadanego średniego udziału transportu zbiorowego; w razie sprzecznych ręcznych założeń model zgłasza niemożliwy zakres.
Wymiana kolejowa jest całoroczną średnią dobową (bez korekty do dnia roboczego); profil godzinowy nie wynika z rozkładów i wymaga kalibracji. Podróże wewnątrz regionu nie są dodawane jako nowe relacje, bo część może być już zawarta w celach pracy, edukacji, zakupów itd. Kolej nie jest jeszcze alternatywną ścieżką w przypisaniu podróży.
Po imporcie lub zmianie ustawień wygeneruj podróże ponownie, następnie przelicz częstotliwości. Poprzedni zapis pozostaje do czasu udanego generowania.
