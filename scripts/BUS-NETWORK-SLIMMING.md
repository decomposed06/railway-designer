# Odchudzanie sieci autobusowej

Nowy przycisk **Odchudź sieć (MILP)** działa na aktualnej, uprzednio
przeliczonej sieci. Parametry znajdują się w ustawieniach projektowania:
domyślnie utrata najwyżej 2% bazowych podróży i kandydaci poniżej 150
wsiadań/dobę. Linie ręczne, z indywidualnie ustawionym taborem lub
wyższym popytem (zapisanym albo ponownie przypisanym) są chronione.
Można wyłączyć automatyczne uruchomienie po generowaniu.

## Model redukcji

1. Pełne przypisanie bazowe przy takcie 30 minut (jak w istniejącym MILP
   częstotliwości). Grupujemy alternatywne, całe odcinki podróży z workera
   po identycznym zbiorze linii. Nie utożsamiamy wsiadań z podróżami.
2. Ochrona aktualnie obsługiwanych punktów obowiązkowych, miejscowości,
   dużych zakładów, szpitali, urzędów i stacji kolejowych. Wykorzystuje
   rzeczywistą sieć pieszą i NMT; gdy nie ma dostępu w grafie, zachowujemy
   co najmniej jedną linię z dotychczasowego zasięgu geometrycznego.
   Raport oznacza przypadki przybliżone i już wcześniej nieobsłużone.
3. MILP minimalizuje względny koszt zestawu linii:
   `1 + 2 * autobusy + wozokm/dobę / 50` dla każdej aktywnej linii.
   To wstępna ocena na podstawie obecnego planu, nie rzeczywiste złotówki.
   Ograniczenia: chronione linie, co najmniej jedna linia dostępna dla
   każdego chronionego punktu i każdej składowej sieci, co najmniej
   98% bazowych odcinków podróży (ustawienie 2%).
4. Zachowujemy spójność składowych na podstawie istniejących transferów
   pieszych i niezależnie przeliczamy wszystkie OD. Jeżeli strata
   przekroczy 2% liczby podróży obsłużonych w bazie, przywracamy część
   usuwanych linii (najpierw większe potoki) i próbujemy ponownie,
   maksymalnie cztery weryfikacje całej paczki. To nie jest gwarancja
   znalezienia globalnego optimum.
5. Dobieramy częstotliwość i tabor na ocalałej sieci. Przed zapisem ponownie
   sprawdzamy popyt, pojemność (brak zwiększonego niedoboru), koszt taboru
   oraz wozokilometry. Oba wskaźniki eksploatacyjne nie mogą wzrosnąć.
   Jeżeli model nie spełnia warunków lub użytkownik anuluje operację,
   pozostała sieć i przypisanie się nie zmieniają. Zapis następuje dopiero
   po akceptacji porównania i pobraniu kopii pierwotnego projektu.

Wstępny model nie przewiduje wszystkich nowych przesiadek ani rozkładu
jazdy. Limit utraty **podróży** jest weryfikowany pełnym przypisaniem na
rzeczywistym modelu, a nie samym pokryciem odcinków przez MILP.

## Zmiany w generowaniu

* Kara za włączenie każdej linii odpowiada dodatkowo 0,75 preferowanej
  długości, niezależnie od faktycznej długości trasy. Wstępnie oceniany
  potencjał jednej przesiadki ma wagę 0,9 zamiast 0,75.
* Zanim utworzona zostanie nowa linia dowozowa, generator szuka możliwości
  przedłużenia istniejącego dowozu od jego zewnętrznego krańca. Nie
  usuwa starych przystanków; przedłużenie mieści się w limicie długości,
  nie powtarza wierzchołków drogi i nie wydłuża nadmiernie nowego dojazdu.
  Samodzielna obsługa peryferii pozostaje możliwa.
* Po normalnym doborze taboru można uruchomić redukcję automatycznie.
  Zapis wyniku redukcji zawsze wymaga potwierdzenia.

Bez nowych migracji i zależności. Wspólny endpoint Python/SciPy ma
dotychczasowe uwierzytelnienie i ograniczenia czasu.

## Testy

```sh
python3 -m unittest discover -s tests -p 'test_bus*.py'
node --test tests/test_bus_network_model.cjs tests/test_bus_network_slimming.cjs
node --check www/simulation/demand.js
```
