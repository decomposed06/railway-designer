# Plan transportowy A4 (PDF)

W aplikacji: **Import / Eksport → Eksport planu transportowego (PDF)**.
Zostanie otwarty podgląd książki w nowej karcie. Kliknij **Zapisz PDF / Drukuj**,
wybierz drukarkę „Zapisz jako PDF”, A4, skalę 100%, bez nagłówków i stopek
przeglądarki. Eksport używa natywnego drukowania PDF przeglądarki; nie wymaga
nowych pakietów PHP, Pythona ani usług zewnętrznych. Mapy to SVG z lokalnymi
fontami (Bahnschrift Condensed, jeśli zainstalowana).

Książka nie uruchamia solvera, nie zmienia projektu i nie przypisuje pasażerów
na nowo. Mapa potencjalnych potoków wymaga natomiast rzutowania zapisanych OD
na graf drogowy; pokazuje szacowany popyt KZ obu kierunków powyżej progu
10 podróży/dobę, a nie zajętość autobusów. W dużym modelu ten krok może zająć
dłuższą chwilę. Brak podkładu lub zapisanych danych jest sygnalizowany
w opracowaniu.

Bilans pracy przewozowej:
- liczba modelowych obiegów/dobę = suma 60 / takt po aktywnych godzinach;
- w planie stałym (bez godzinowego planu usług) przyjęto dotychczasowe 18 h;
- kursy/dobę = obiegi × liczba kierunków, wozokm = obiegi × suma długości
  kierunków; stąd kursy × średnia długość kursu = wozokm;
- wartości są szacunkowe (mogą być ułamkowe), bez kursów technicznych i rezerwy.

Do książki trafiają istniejące profile kierunkowe i OD, nazwy miejscowości,
generatory powiązane z zapisanymi podróżami i komórki celów przypisania.
Przyporządkowanie generatorów do linii według komórki nie identyfikuje
precyzyjnie poszczególnych obiektów. Parametry historyczne generowania popytu
są przywracane z zapisu; nowe przeliczenia zachowują także zestaw parametrów
sieci w raporcie. W starszych raportach eksport jawnie oznacza aktualne
nastawy jako niepotwierdzone historycznie.

Test: `node tests/test_transport_book.cjs`. Można zapisać techniczny podgląd
testowy: `BOOK_TEST_HTML=/tmp/transport-book.html node tests/test_transport_book.cjs`.
To sztuczne dane do kontroli, nie raport faktycznej sieci.
