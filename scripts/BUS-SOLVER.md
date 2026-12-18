# Model korytarzowy ze stałym popytem

Na serwerze Ubuntu:
```sh
sudo apt install python3-scipy
/usr/bin/python3 -c 'from scipy.optimize import milp; print("MILP OK")'
```
Wymagane SciPy >= 1.9, PHP z `proc_open` oraz dostęp użytkownika PHP do
`scripts/solve-bus-corridors.py`. Bez tych zależności nowy model zgłosi błąd;
poprzedni model pozostaje dostępny z listy wyboru.

Model wykonuje przypisanie bazowe przy takcie 30 min, zachowuje zaakceptowane
pasażerokursy (również nogi podróży z przesiadką) według godziny wsiadania,
zwraca warianty taboru/taktu dla całej sieci. Domyślny tryb „MILP – stały popyt
(1 przypisanie)” zwraca również rozdział pasażerów z każdej elastycznej grupy.
Przeglądarka zachowuje bazowe relacje OD, przesiadki, godziny wsiadania i
akceptowany popyt; na podstawie rozdziału MILP odtwarza wejścia, wyjścia,
cele podróży i godzinowe napełnienia. Wspólne relacje rozdziela bez ponownego
wyszukiwania tras. Zamiana linii jest możliwa tylko w ramach dopuszczonych
alternatyw o tych samych fizycznych przystankach początku i końca. Model nie
optymalizuje rozkładu minutowego, przesiadek ani zmiennych częstotliwości w dobie.
Koszt jest względny, zgodny z dotychczasowym modelem. Limit solvera: 40 s,
tolerancja względna 1%, limit całego procesu 65 s. Dopuszczalny incumbent
może zostać zwrócony bez dowodu optymalności. Limit techniczny taktu: 640 min.

Kontrola bilansu i pojemności odtwarza przepływy z relacji i sprawdza ich
zgodność z rozwiązaniem MILP. W razie niespójności plan nie jest zapisywany.
To plan pojemnościowy, nie niezależna prognoza zachowania pasażerów czy
wykonalności przesiadek w rozkładzie minutowym. Tryb „MILP – ponowny wybór
połączeń (2 przypisania)” pozostaje dostępny do porównania; przy nieudanej
weryfikacji wymaga potwierdzenia zapisu.

Testy:
```sh
python3 -m unittest discover -s tests
node tests/test_bus_assignment_groups.cjs
node tests/test_fixed_demand.cjs
```

Jeżeli główny MILP nie znajduje planu, dodatkowy model ciągły (limit 12 s)
zachowuje wszystkie grupy popytu i minimalizuje łączną dodatkową pojemność
powyżej maksymalnych dozwolonych wariantów. Raport diagnozy pokazuje godzinę,
kierunek, odcinek, pojemność wymaganą i dopuszczalną, oraz czy popyt wyłączny
sam przekracza limit. Niedobory na wspólnych odcinkach są jednym z możliwych
rozdziałów, nie liczbą nieobsłużonych pasażerów. Przy braku dowodu optimum
diagnoza jest przykładowa. Nie zapisuje się przeciążonego planu. Jeśli model
ciągły znajduje rozdział bez niedoborów, dobiera się warianty taboru i sprawdza
pełną macierz ograniczeń MILP; taki plan awaryjny wymaga potwierdzenia zapisu
i nie jest oznaczany jako optimum. Model wejściowy z diagnozą można pobrać
z profilera ostatniej próby.

## Zmienny takt (max/min)

Model „MILP – zmienny takt (max/min)” wykonuje jedno przypisanie bazowe. Dla każdej linii wyznacza godziny szczytowe, gdy bazowy potok kierunkowy osiąga co najmniej 60% jej maksymalnego dodatniego potoku. Każda godzina z choć jedną dopuszczalną relacją może być obsłużona; w pozostałe godziny model nie planuje kursów. Solver wspólnie dobiera dwa takty na linię, jeden typ pojazdu na linię i rozdział całych nóg podróży między liniami. Szczytowa pojemność nie jest mniejsza od podstawowej, a każdy przekrój jest sprawdzony z pojemnością właściwej godziny. Jeżeli w danym okresie wszystkie relacje są obsłużone innymi liniami, dopuszczalna jest rezygnacja z kursów. Godziny okresów są ustalane przed optymalizacją (na bazowym przypisaniu), nie są iteracyjnie poszukiwane.

Automatyczny dobór wielkości pojazdu stosuje tę samą zasadę co model stały:
przegubowy wymaga najkrótszego dodatniego taktu nie większego niż 30 min,
solo nie większego niż 60 min, minibus ma dostęp do pełnego zakresu taktów.
Ograniczenie dotyczy najszybszego aktywnego okresu (szczytu, a jeżeli nie ma
szczytu, okresu podstawowego). Nie ogranicza taktu poza szczytem: przegubowy
60/15 pozostaje dopuszczalny, 640/320 nie. Ręczne przypięcie typu pojazdu
pozostaje wyjątkiem. Filtr jest w solverze przed budową MILP, a klient sprawdza
zwrócony wariant przed zapisem. Nie zmieniono bilansu popytu ani limitów
minimalnej obsługi linii.

W zapisie projektu pojawia się `servicePlan` (dwa takty, 24 oznaczenia okresów). Dotychczasowe pole `interval` zawiera najkrótszy dodatni takt dla zgodności ze starszymi projektami; 640 dla całkowicie nieczynnej linii. Długie odstępy to średnia pojemność godzinowa, a nie gwarancja konkretnego odjazdu w każdej godzinie. Raport pokazuje godziny bez kursów, godziny szczytowe, wykres potoku i limitu godzinowego, wozokilometry w dobie oraz szacowane pojazdy według taktów. Flota całej sieci to suma maksymalnych potrzeb linii, bez współdzielenia pojazdów między liniami. Koszt okresowy to suma godzinowych kosztów w aktywnych godzinach, a poprzedni stały takt porównywany jest w godzinach potencjalnej obsługi w tym samym modelu. Nie jest to rozkład ani plan obiegów (nie uwzględnia przejść między okresami). Dotychczasowe modele ze stałym taktem nadal dostępne.

Test: `node tests/test_service_periods.cjs` oraz `python3 -m unittest discover -s tests -p test_bus_solver.py`.
