# Przedszkola – model podróży w dniu roboczym

W warstwie **Zatrudnienie** kliknąć znacznik przedszkola i podać liczbę
pracowników oraz niezależnie liczbę dzieci. Dla nieznanej liczby dzieci
pole pozostawić puste. Można wskazać ręcznie rejony pochodzenia dzieci.
Ręcznie dodany generator może również mieć typ „Przedszkole”.

Pracownicy są częścią dotychczasowego grawitacyjnego modelu pracy:
liczba pracowników, godziny zmian, liczebności zmian i udział KZ.
Przedszkolaki mają własny budżet populacji w komórkach mieszkalnych.
Rejony ręczne mają pierwszeństwo (ich braków nie uzupełniamy z innego
rejonu); następnie deklarowane liczby dzieci, na końcu placówki bez
znanej liczby wychowanków. Sumy nie przekraczają dostępnej populacji
przedszkolnej. Nazwane duplikaty w promieniu 150 m są łączone w jeden
obiekt, w tym w dojazdach pracowników. Dane z korekty mają pierwszeństwo
przed szacunkowymi.

**Pochodzenie dzieci:** w całej gminie (w miastach na prawach powiatu
w całym mieście), jeśli import granic rozpoznaje oba końce relacji.
Przy braku granic używamy zasięgu 10 km. Udział rejonu jest proporcjonalny
do pozostałej populacji przedszkolnej i wagi (2^{-d/1.5}), gdzie (d)
jest odległością w km. Skalę spadku wagi i zasięg awaryjny można ustawić
w parametrach symulacji. Rejony wskazane ręcznie mogą przekroczyć granicę.
To syntetyczny rozkład, nie dane o konkretnych dzieciach.

**Godziny:** wszyscy wychowankowie przyjeżdżają w godzinie 07:00–08:00;
powroty rozdzielamy równomiernie (z dokładnością do jednego dziecka)
na godziny 14:00–15:00, 15:00–16:00 i 16:00–17:00, licząc 1 opiekuna
towarzyszącego dziecku w każdym kierunku. Nie tworzymy niezależnych
podróży samego opiekuna przed/po odprowadzeniu dziecka, ponieważ mogą
być częścią jego istniejącego dojazdu do pracy. 100 dzieci = 200
podróży osób do placówki + 200 z placówki; 11 pracowników to odrębne
maks. 22 podróże do/z pracy. Modelowany udział KZ i dostępność piesza
redukują te liczby do potoku autobusowego. Przy braku populacji lub
deklaracji model raportuje przydziały, a nie wymusza nierealnej liczby.

Potoki `kindergarten` mają identyfikator obiektu i godzinę, trafiają
do wspólnego modelu sieci, eksportu i raportów. W oknie obiektu można
zobaczyć same potoki dzieci z opiekunami. Po aktualizacji wymagane
jest ponowne wygenerowanie podróży (wersja modelu 3).

Test: `node tests/test_kindergarten_demand.cjs`.
