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
