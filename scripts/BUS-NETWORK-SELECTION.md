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
