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
**Dane i generatory ruchu → Stacje kolejowe – dane UTK i dojazdy**: udział wymiany na podróże z/do obszaru zewnętrznego (domyślnie 50%) i ewentualna korekta wymiany. Parametr **Zasięg oddziaływania stacji kolejowej** w parametrach symulacji ma domyślnie 8 km i obowiązuje wszystkie stacje. Wcześniejsze indywidualne udziały autobusowe i zasięgi nie są już stosowane.
Model grawitacyjny zachowuje dobową wymianę zewnętrzną każdej stacji, rozdziela ją według populacji, odległości (jądro jak dla pracy, połowa wagi przy 1/4 zasięgu) i konkurencji stacji o te same rejony. Nie ma zmierzonych wielkości potoków z poszczególnych gospodarstw, dlatego jedynie margines stacyjny jest twardym ograniczeniem. Godziny są dzielone orientacyjnie, a stacje bez zaludnionych rejonów w zasięgu wykazywane jako nieprzypisane.
Podróżni kolejowi nie podlegają kalibracji średniego udziału KZ (np. 20%) pozostałych celów. Cały przypisany ruch zewnętrzny bierze udział w wyborze pieszo/autobusem: czas po sieci pieszej z NMT jest porównywany z czasem dojścia, oczekiwania, jazdy i przesiadek. Szybsze dojście wygrywa, o ile mieści się w istniejącym limicie czasu podróży pieszej; brak atrakcyjnego dojścia do autobusu może również skierować pasażera na piechotę, jeśli taka droga jest dostępna. Brak obu opcji jest raportowany, a nie automatycznie przypisywany autobusowi. Samochód, taksówki i rowery nie są osobnymi alternatywami – to scenariusz dojazdów pieszo/KZ, nie zmierzony udział autobusu.
Raport i dymek stacji pokazują liczbę podróży pieszych (także w tej samej komórce 100 m), autobusowych i brak obsługi, wraz z udziałem autobusów. Wynik przy MILP ze stałym popytem odpowiada przypisaniu bazowemu (takt 30 min), nie końcowemu rozkładowi; ponowne przypisanie w wariancie dwupassowym wykorzystuje takty przy drugim przebiegu.
Wymiana kolejowa jest całoroczną średnią dobową (bez korekty do dnia roboczego); profil godzinowy nie wynika z rozkładów i wymaga kalibracji. Podróże wewnątrz regionu nie są dodawane jako nowe relacje, bo część może być już zawarta w celach pracy, edukacji, zakupów itd. Kolej nie jest jeszcze alternatywną ścieżką w przypisaniu podróży.
Po imporcie lub zmianie ustawień wygeneruj podróże ponownie, następnie przelicz częstotliwości. Poprzedni zapis pozostaje do czasu udanego generowania.
