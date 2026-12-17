# Eksperymentalny model korytarzowy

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
zwraca warianty taboru/taktu dla całej sieci i wykonuje jedno niezależne
przypisanie kontrolne. Zamiana linii jest możliwa tylko w ramach dopuszczonych
alternatyw o tych samych fizycznych przystankach początku i końca. Model nie
optymalizuje rozkładu minutowego, przesiadek ani zmiennych częstotliwości w dobie.
Koszt jest względny, zgodny z dotychczasowym modelem. Limit solvera: 40 s,
tolerancja względna 1%, limit całego procesu 65 s. Dopuszczalny incumbent
może zostać zwrócony bez dowodu optymalności. Limit techniczny taktu: 640 min.

Weryfikacja porównuje liczbę obsługiwanych podróży i przeciążenia; nie zmienia
wyniku automatycznie. Jeśli wynik zawodzi, zapis eksperymentalnego wariantu
wymaga potwierdzenia. Porównanie pojedynczych potoków jest w raporcie MILP.

Testy:
```sh
python3 -m unittest discover -s tests
node tests/test_bus_assignment_groups.cjs
```
