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
diagnoza jest przykładowa. Także przy niedoborze model dobiera rzeczywiste
dopuszczalne warianty taboru i taktów, minimalizując niedobór w odzyskanym
rozdziale, a następnie koszt. Sprawdza pełny bilans grup i wszystkie
ograniczenia usługowe; wyłącznie ograniczenia pojemności mogą zostać jawnie
niespełnione. Wynik zawiera `fallback.overloaded: true`, niedobory względem
wybranej oferty i pełne napełnienia. Nie jest oznaczany jako optimum MILP.
Tak przeciążony plan można zapisać po potwierdzeniu użytkownika; jego
popyt nie oznacza liczby pasażerów, których da się faktycznie przewieźć.
Jeśli model ciągły znajduje rozdział bez niedoborów, dopuszczalny plan
awaryjny również wymaga potwierdzenia zapisu. Model wejściowy z diagnozą można pobrać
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

### Takty standardowe i pojedyncze kursy (model godzinowy)

W modelu okresowym klient wysyła `scheduled: true`, `lineDirections` (1
lub 2) i warianty 0/10/20/30/60/120 minut. Solver wybiera dla każdej linii
jeden typ taboru i jeden z dwóch sposobów obsługi:

* regularny takt podstawowy/szczytowy (0 oznacza wyłączenie okresu);
  120 minut jest średnią przepustowością, nie rozkładem minutowym, i nie
  jest dostępne w izolowanych jednogodzinnych okresach;
* pojedyncze kursy, najwyżej 11 na dobę na kierunek (poniżej 12 kursów
  taktu dwugodzinnego w dobie). Każdy kurs ma pełną pojemność jednego
  pojazdu przy docelowym napełnieniu; decyzje godzinowe są niezależne
  dla obu kierunków, ale typ pojazdu jest wspólny dla linii.

Wariant rzadki ma pole `servicePlan: {version:2, mode:"sparse",
departures:[[7,15],[16]]}`. Liczby oznaczają GODZINY modelu
(np. 7 = 07:00–08:00), nie odjazd z konkretnego krańca;
na mapie i w raporcie wyświetlamy proponowane godziny.
Pole `interval` dla kompatybilności wynosi 120, lecz nie jest taktem
takiej linii. Pojemność godzinowa i raport korytarzowy uwzględniają
konkretny kierunek. Liczba kursów i wozokilometry uwzględniają
rzeczywiste kierunki; przy braku ich długości używamy średniej.
Szacowany koszt jednego kursu to koszt godziny taktu 60 podzielony
przez liczbę kierunków; nie są to stawki operatora ani plan obiegów.
Szacunek liczby pojazdów w trybie rzadkim uwzględnia nakładanie się
kursów o przybliżonym czasie przejazdu, ale nie pozycję pojazdu.

Wszystkie grupy i ich godziny są nadal zachowane. Nie przesuwamy
potoków z sąsiednich godzin ani nie symulujemy czasowych przesiadek.
Jeśli nawet mały popyt występuje przez wiele godzin i nie może
przejść na inną linię, wymagany pozostaje takt regularny. Starsza
wersja modelu okresowego pozostaje obsługiwana przez API, a modele
stałe mają teraz standardowe takty. Poprzedni iteracyjny model nie
został zmieniony.

Testy: `python3 -m unittest discover -s tests -p 'test_bus*.py'`
oraz `node tests/test_service_periods.cjs`.

### Akceptacja obliczonego planu

Dopuszczalny plan awaryjny (bez potwierdzonego optimum) oraz eksperymentalny
wariant po nieudanej weryfikacji pokazują teraz okno w aplikacji, z bilansem
podróży, przeciążeniami, liczbą pojazdów i kosztem względnym. Obliczony plan
czeka w pamięci na decyzję użytkownika; utrata fokusu lub przejście do innej
karty przeglądarki nie oznacza odrzucenia. Dopiero „Zapisz” uruchamia zapis
sieci. „Zachowaj poprzedni plan” lub Escape świadomie kończą operację bez
zmiany częstotliwości. Nie jest to błąd solvera.

W modelu stałego popytu jawny wariant awaryjny wyłącznie z niedoborem
pojemności nadal przechodzi do okna „Zapisz plan z niedoborem”.
Nieoczekiwane naruszenie ograniczeń, błędne odtworzenie napełnień lub
bilansu odrzuca plan MILP, ale nie blokuje zapisu przypisania bazowego.
Przywracany jest poprzedni typ taboru i plan częstotliwości; zachowane
są potoki, wejścia i wyjścia, diagnostyka oraz nieobsłużone podróże.
Raport pokazuje różnice plan minus baza w podróżach i wsiadaniach,
niedobory pojemności w odrzuconym planie oraz w zachowanej ofercie.
Jeżeli odtworzenie nie zostało zakończone, raport wskazuje dostępny
błąd grupy lub linii i nie podaje nieznanej różnicy jako zera.
Błąd samego przypisania nadal blokuje zapis. Nie zmieniono limitów
czasu solverów.
