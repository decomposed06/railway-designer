# MILP wyboru zestawu linii

W ustawieniach projektowania sieci znajduje się pole **Algorytm generowania**.
Domyślnie „MILP – wybór zestawu linii”, poprzedni generator zachłanny można
wybrać w tym samym polu. Waga kosztu tras (1 domyślnie) jest niezależna od
wagi kosztu taboru.

1. Dotychczasowy graf drogowy wyznacza kandydatów z 600 głównych relacji OD
   oraz węzłów popytu. Do puli mieszczącej się w granicach długości dochodzi
   do 60 wydłużonych krótkich kandydatów.
2. Model planowania wykorzystuje zasięgi automatycznie rozmieszczonych
   przystanków. Waga OD to dzienny popyt KZ, nie całkowity popyt podróży.
   Dla pierwszych 2000 relacji o dostępnych końcach (malejąco wg popytu)
   badamy także do 6 par linii o wspólnym projektowanym przystanku.
3. SciPy/HiGHS w istniejącym uwierzytelnionym `/api/bus-solver.php` wybiera
   binarnie linie. Dzienny potencjał bezpośredni liczy się z wagą 1, z jedną
   przesiadką z wagą 0,9. Jedna relacja daje korzyść najwyżej raz;
   przesiadka wymaga aktywacji obu linii. Kara za wybór linii wynosi
   `max(1, 0.001 * całkowity popyt KZ) * (km + 0.75 * preferowana długość) / preferowana długość * waga kosztu tras`.
   Jest to przybliżony koszt długości i aktywacji linii, nie koszt eksploatacji.
4. Solver ma limit 35 sekund i tolerancję MIP 1%. Rozwiązanie z limitu czasu
   można zaakceptować wyłącznie jako dopuszczalne. Klient niezależnie
   odtwarza bilans i funkcję celu. Limity wielkości to 2000 kandydatów,
   20 tys. par, 50 tys. grup OD i 500 tys. referencji. Zbieżne grupy są
   agregowane. Pominięty przez limit popyt jest raportowany.
5. Wybrane trasy przechodzą istniejący test spójności i są uzupełniane
   łącznikami, dowozami, obsługą miejscowości, punktów obowiązkowych i
   zakładów, optymalizacją przystanków oraz przebiegami w obu kierunkach.
   Jeżeli MILP nie zwróci planu, bilans nie jest zgodny lub nie da się
   połączyć wybranych tras, aplikacja wyraźnie raportuje powrót do
   generatora zachłannego.
6. Następuje właściwe przypisanie pasażerów i wybrana w GUI metoda
   optymalizacji częstotliwości/taboru. Raport wyboru tras to oszacowanie
   wstępne, a nie wynik końcowego przypisania. Niemożliwe dojścia w realnej
   sieci pieszej, kierunkowość, czas oczekiwania, zajętość pojazdów i kolejne
   przesiadki są oceniane dopiero na dalszym etapie. Nie jest to globalne
   optimum wszystkich możliwych tras ani column generation.

Nie potrzeba nowej migracji ani zależności: używany jest dotychczasowy
Python/SciPy (>= 1.9); wspólny lock i limit HTTP solvera pozostają bez zmian.

## Testy

```sh
python3 -m unittest discover -s tests -p 'test_bus*.py'
node --test tests/test_bus_network_model.cjs
node --check www/simulation/demand.js
```

Konsolidacja dowozów i opcjonalny drugi MILP redukcji istniejącej sieci:
[BUS-NETWORK-SLIMMING.md](BUS-NETWORK-SLIMMING.md).

## Zintegrowany generator (domyślny MILP)

W ustawieniach projektowania sieci → **Wybór przebiegów linii** dotychczasowe
`milp` korzysta teraz z nowego generatora. Poprzedni generator pozostaje
jako „MILP – poprzedni generator z osobnymi dowozami”. Nie ma docelowej
ani maksymalnej *planistycznej* liczby linii. Dotychczasowy techniczny limit
generatora roboczego i limity rozmiaru macierzy solvera nadal zabezpieczają
aplikację przed nieograniczonym czasem i pamięcią.

1. Pierwszy wybór magistral, dowozy oraz łączniki tworzą sieć roboczą **bez
   zapisu do projektu**. Przypisanie przy wspólnym takcie 30 min daje m.in.
   szczytowe potoki godzinowe na odcinkach każdej linii.
2. Kandydaci obejmują wszystkie trasy robocze, a także warianty przelotowe
   (do trzech iteracji łączenia). Łączniki między końcami po istniejącym
   grafie drogowym, stare przystanki pozostają, nie dopuszczamy powtórzonych
   wierzchołków ani niedozwolonego odwrócenia jednokierunkowej drogi.
3. Dla każdego wariantu szacujemy jeden typ pojazdu (30/80/120 osób) i
   potrzebny takt 10/20/30/60/120 min osobno w godzinach. Na połączonej
   trasie takt wynika z największego potoku na jej odcinkach, a kilometry
   i cykl pojazdu liczone są dla **całej** długości. Kandydat bez
   dopuszczalnej pojemności nie jest wariantem scalenia. Koszt względny
   uwzględnia potrzebne autobusy, pracę przewozową i koszt typu,
   a także koszt aktywacji i dodatkową karę bardzo krótkiej trasy.
   Jest to przybliżony koszt (w tym takty uśrednione w godzinie), nie
   rozkład jazdy; ostateczne potoki po zmianie siatki są jeszcze nieznane.
4. Drugi MILP wybiera wspólnie magistrale, uzupełnienia, peryferia, łączniki
   oraz scalenia. Twardo chroni grupy miejsc z dostępem w sieci roboczej
   i minimalny potencjał obsługi tej sieci w modelu OD. Podróż bezpośrednia
   ma większą wartość niż z przesiadką. Nie narzucamy liczby wybranych linii.
5. Spójność, dojścia do miejscowości i dużych zakładów, legalne przebiegi
   w obu kierunkach oraz rzeczywiste przypisanie przy 30 min weryfikowane
   są ponownie. W razie utraty podróży można przywrócić partie tras na
   podstawie **nieobsłużonych relacji**, do dwóch prób naprawczych.
6. Następuje właściwy solver częstotliwości i taboru. Zapisywany jest
   dopiero zaakceptowany wariant po kontroli bilansu podróży i pojemności.
   Próg utraty (domyślnie 2%) porównuje istniejący projekt z nowym przy
   identycznym popycie i takcie bazowym; jeśli nie ma projektu, odniesieniem
   jest sieć robocza. Odmowa lub niepowodzenie pozostawia stary projekt.
   Dodatkowe automatyczne odchudzanie nie uruchamia się po tym trybie,
   aby nie składać kolejnych limitów utraty.

Wynik nie gwarantuje liczby 108, minimalnej flotylli ani globalnego optimum
wszystkich możliwych tras. Raport pokazuje liczbę wariantów, scalenia,
przywrócone linie, chronione miejsca, szacowaną i rzeczywistą pracę
przewozową oraz udział podróży bezpośrednich. Testy: dodatkowo
`node --test tests/test_bus_network_compact.cjs`.

Porównanie historyczne zachowuje zapisane przebiegi projektu odniesienia.
Jeżeli istniejąca linia ma niepełne kierunki, używa dotychczasowego
przybliżenia przypisania i raportuje numer linii; nie blokuje to generowania
i nie zmienia zapisanej sieci. Niepełne linie robocze są pomijane w puli
kandydatów, a nowy projekt nadal wymaga pełnych legalnych kierunków.

### Naprawa obsługi zakładów i miejscowości

Duże zakłady mają dodatkowe grupy ochrony wyznaczane z tych samych współrzędnych
i rzeczywistej sieci pieszej, co kontrola po wyborze MILP (bez zastępowania
dojścia odległością w linii prostej). Nawet gdy wybór tras utraci dostęp,
generator nie przerywa automatycznie po pierwszej takiej utracie:

- najpierw dodaje przystanek na istniejącym przebiegu, jeśli jest możliwe
  potwierdzone dojście;
- rozpatruje dociągnięcie pobliskiego krańca linii (do 6 km dodatkowej trasy,
  w ustawionej maksymalnej długości linii), bez likwidacji starych przystanków
  i bez powtórzenia odcinków. Porównuje wzrost kosztu całej linii z kosztem
  przywrócenia osobnej trasy; do oszacowania pojemności bezpiecznie dodaje
  godzinowe potoki zakładu do bazowego profilu linii;
- jeśli przedłużenie jest niemożliwe lub droższe, przywraca odpowiednią
  trasę roboczą albo próbuje utworzyć dowóz sprawdzony pod kątem kierunków;
- wykonuje ponownie przypisanie i dobór częstotliwości/taboru. Raportuje
  naprawione dojścia i te, których mimo prób nie udało się odzyskać.
  Nieodzyskane dojścia pozostają widocznym ostrzeżeniem w potwierdzeniu
  zapisu, ale nadal obowiązują kontrole potoków, pojemności i legalności
  tras. Bez akceptacji poprzedni projekt pozostaje bez zmian.

### Corridor-first compact generation

The integrated default first routes the 600 largest aggregated OD relations
and accumulates their estimated daily demand on physical road edges. It
creates the highest-demand nonduplicated trunk candidates before generating
other hub pairs and filling gaps with the working network. This replaces
the first intermediate route-selection MILP (the final integrated MILP
remains). No target count of routes is imposed.

After baseline assignments, the largest measured hourly corridor flows
are re-evaluated in both directions. Working and reference assignments
are independent scenarios (take their maximum, not their sum). Contiguous
shared road sections with at least three source routes are considered in
descending measured peak order, without counting the same busiest edge twice. Up to 24 priority groups and 250
geometric alternatives bound the candidate model, not the number of
selected routes. In addition to original through routes, the candidate
pool contains trunks, short turns around local high-load sections, and
shorter feeder tails ending at an existing stop on the trunk. New slices
must be reversible on the road graph; current route geometry and coverage
remain alternatives.

Price trunk candidates using the aggregated hourly corridor flow and the
whole cycle length. Busy corridors (at least 120 passengers/hour in the
baseline) target a regular headway of at most 20 minutes in active hours;
at least 60 passengers/hour target 30 minutes. Peak loads larger than a
single maximum-capacity service are distributed over multiple alternatives.
For each priority corridor, the MILP prices both an estimated shortage of
capacity on its busiest physical road edge and redundant complete routes.
These are soft costs, not prohibitions: if accessibility or capacity
requires additional routes the model can retain them. Independent
verification recomputes both penalties. Transfer-based alternatives are
considered across a broader set of OD relations (including new feeders),
with a 0.9 planning weight for one transfer. Actual walking paths,
directions, demand and fleet capacity are verified after generation;
the planning constraints alone do not prove a validated timetable.

Scheduled service must respect selected trunk headways during active
periods rather than consolidate them into isolated courses. If the fleet
MILP fails during generation, the measured baseline allocation is retained
and each new line is independently sized to its hourly directional peak
and trunk headway (with any residual shortage reported). The solver failure
is still reported; this emergency offer is not an optimized shared
allocation. Ordinary manual recalculation retains its earlier recovery
behavior.

### Coverage-first compact generation

The integrated candidate pool also includes complete, non-manual geometries
from the current project. Its baseline demand is still the freshly generated
working network, not the union of working and reference assignments. Short
low-ridership feeders can contribute branch alternatives: extend a nearby
line terminal along legal road edges through its exclusive stops, preserving
the original route and stop order. A merge is priced with a single vehicle
type and two regular service bands, including the load from the feeder.
The candidate cost uses estimated peak fleet and daily vehicle-kilometres
rather than an additional arbitrary penalty for short lines.

Residential planning cells already reached by working/reference candidates
receive coverage constraints alongside workplaces and settlements. Equal
choice sets are deduplicated; if the coverage constraint budget is reached,
a reference candidate is required rather than silently dropping a cell.
This planning constraint uses geographic reach; the final review separately
computes real walking-network accessibility, using elevation when available,
to stops with at least one actual directional course. It compares total
covered residents, access attractiveness, gained/lost coverage and major
workplaces, plus buses, daily vehicle-km and unserved journeys.

After the first successful frequency solve, a single additional batch may
absorb short feeders or remove unused duplicated stop sequences. A new
assignment and capacity MILP must prove that fleet/km do not increase, cost
decreases, previously active stops remain served, and base ridership and
access do not deteriorate (0.5-trip numeric tolerance). On failure retain
the first generated draft. Generation automatically saves the selected
routes before frequency calculation, then saves the calculated network
before the walking-access comparison. Capacity, journey loss, incomplete
directions, higher costs and coverage issues are diagnostics in the
non-modal progress panel and report, not grounds for blocking a save.
If calculation fails, preserve the latest available nonempty draft. If
server synchronization fails, keep the latest draft in the current tab
with retry and JSON export. The frequency model still validates its own
solution and retains its baseline if reconstruction fails. Manual
frequency recalculation and manual slimming retain their explicit review;
optional automatic slimming only applies a validated improvement, without
waiting for confirmation. The frequency calculation supplies the actual
assignment check instead of repeating up to three full preliminary
assignments. These tests are heuristic
candidate generation plus exact checks of the chosen variants, not a proof
of the globally cheapest or geographically maximal bus network.

### Common stops and existing OSM stops

The bus/foot road geometry includes projected vertices for available OSM bus
stops (explicit bus platforms and stop positions; maximum projection 45 m).
Existing points on the same road are preferred over synthetic locations,
including when generating line endpoints. Nearby platform/stop-position
duplicates on the same road are consolidated, not across parallel roads.
The shared-stop planner uses actual road adjacency, not just geographic
proximity or matching street names. Each retained stop is assigned to all
automatic directions using its incident road edge. OSM stops are selected first; near-identical same-road platforms are
deduplicated (35 m, or 100 m for identical normalized names). A synthetic
point is only selected if a demand/residential planning cell is not
reachable from the retained stops of a relevant direction. The default
synthetic spacing is 400 m along the route, relaxed to 250 m for remaining
access gaps. Shorter distances are permitted for terminals, protected
workplace/settlement anchors, manual choices and actual OSM stops.
Any remaining uncovered direction/cell pairs are diagnostic rather than
silently creating a dense cluster. These catchments use the existing
geographic planning model; the final assignment and workplace coverage
checks use actual walking-network distances. Repeated protection checks
replace outdated anchors instead of accumulating them.
The working, candidate and selected network are normalized before their
respective assignment/selection stages; persisted directional stop layouts
are reused during normal frequency recalculation until the geometry, stop selection or policy version changes.

There is no separate stop-unification command. Generation normalizes the
working and selected networks automatically, and normal frequency
recalculation also normalizes the entire loaded network before assigning
passengers (including old imports and changes to other lines). Saved complete
directions whose stop selection still matches are reused, rather than routed
again merely to unify stops. Important access anchors, explicit manual
directions and exclusions are retained. The ordinary frequency calculation
and save/rejection flow remain unchanged; changed stop layouts and passenger
results are saved together, with the original project available for undo.
Imported OSM data determine which real stops are available; unmapped gaps
still require synthetic stops.

### Compact corridors (one or two through services)

The integrated generator ranks corridors by load but looks for dense common
sections at multiple overlap thresholds, so a group of three routes on an
approach cannot hide a much larger shared corridor. A maximum of two
through routes per detected physical corridor is attempted as a hard MILP
constraint (no network-wide line-count target). The second service is
discouraged when a single vehicle/takt combination can meet the measured
peak. Only dedicated, substantially coincident trunk alternatives receive
the shared hourly demand in their cost estimate; crossing or extending to
a corridor no longer forces a fast takt. Feeder cuts use their actual
section loads when available. The final assignment determines the actual
fleet/takt; shortage remains visible as a diagnostic.

If the strict model has no incumbent within its budget, a bounded relaxed
solve preserves protected access and minimum covered demand; the result
explicitly indicates any exceedance. Recovery of missed destinations is
followed by another overlap check. Redundant portions can be removed only
at common stops, retaining every stop and a reversible feeder without
increasing the number of lines. Conflicts that cannot be repaired this
way remain visible as warnings, rather than deleting access or silently
restoring the old network.

Large rail, school, shopping and employment generators supplement high OD
hubs; the model protects reachable major destinations and residential
coverage. The service objective includes a fixed cost for each line and a
cost for *unique* physical stops (lower for existing OSM stops), along
with fleet and vehicle-km estimates. Existing stop-spacing rules remain
in force. The exact values are planning weights, not a financial model.
