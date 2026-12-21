# Kalibracja dojazdów do pracy (GUS)
Źródła: [BDL API](https://api.stat.gov.pl/home/bdlapi), [NSP 2021 – macierz XLSX](https://stat.gov.pl/spisy-powszechne/nsp-2021/nsp-2021-wyniki-ostateczne/macierz-przeplywow-ludnosci-zwiazanych-z-zatrudnieniem-nsp-2021,9,2.html).
BDL: 72305 ludność, 1735392 pracujący ogółem według miejsca zamieszkania (P4506), 1735396 pracujący według siedziby pracy głównej (P4508). Rok domyślny 2025.

## Import
Na serwerze:
```sh
python3 scripts/import-gus-commuting.py
```
API jest limitowane. Opcjonalny BDL_API_KEY jako zmienna środowiskowa zwiększa limity. Strony danych są buforowane w cache/gus-commuting, dzięki czemu ponowne uruchomienie kontynuuje pobieranie; aby odświeżyć dane, użyj nowego --cache. Domyślnie pobierane jest tylko województwo dolnośląskie (ID BDL 030200000000). Zakres można zmienić przez --parent-id (12 cyfr). Import wypisuje postęp, adres nieudanego zapytania i treść błędu API; ponawia przejściowe błędy maksymalnie trzy razy. Jeżeli serwer wskazuje dłuższy limit lub nadal zwraca błąd, uruchom import ponownie później. Przy uporczywych błędach można spróbować --page-size 50 (osobny cache). Alternatywny --bdl-csv przyjmuje CSV z kolumnami teryt,name,population,residentsWorking,workplaceWorkers.
Plik NSP najlepiej pobrać z GUS ręcznie. Do XLSX potrzebne openpyxl.
```sh
python3 scripts/import-gus-commuting.py --inspect /tmp/macierz.xlsx
python3 scripts/import-gus-commuting.py --matrix /tmp/macierz.xlsx --sheet 'NAZWA ARKUSZA' --columns A,B,C --skip 1
```
A,B,C i 1 są przykładami, trzeba wskazać rzeczywiste kolumny TERYT zamieszkania, TERYT pracy, liczba osób oraz liczbę nagłówków. Wybierz tabelę z rozłącznymi jednostkami, bez sum zbiorczych. Alternatywa: CSV z 3 kolumnami i nagłówkiem (teryt zamieszkania, teryt pracy, liczba). Import nie nadpisze istniejącego JSON, jeśli odczyt danych zakończy się błędem. Do API trafia data/walbrzych/gus-commuting.json, nie trzeba zmieniać bazy.
## Model
Wymagane granice gmin z TERYT (admin-boundaries.geojson), jak dla urzędów. Włącz opcję w Dane i generatory ruchu, wygeneruj potoki i przelicz sieć. Bez pliku importu lub przy wyłączonej opcji pozostaje dotychczasowe 45% (lub nastawa użytkownika); przy częściowych danych brakujące gminy również stosują poprzedni procent.
Liczba pracujących mieszkańców wynika z udziału BDL w populacji i z rzeczywistej modelowanej liczby mieszkańców, nie z sum dla całej częściowo pokrytej gminy. Suma znanych miejsc pracy w gminie jest ograniczona liczbą BDL; deklaracje zakładów, zmiany i ustawienia KZ nie są modyfikowane. Brakujących miejsc pracy nie tworzymy. Siedziba główna może różnić się od faktycznej lokalizacji.
Macierz NSP 2021 jest priorytetem historycznym: lokalne relacje są szacowane, brak obserwacji nie oznacza zera. Dopasowanie IPF na poziomie gmin tworzy cele zgodne z marginesami rzeczywiście modelowanych mieszkańców i stanowisk. Cele zaokrąglamy do całkowitych kwot OD z zachowaniem obu marginesów. Następnie rozdzielamy kwoty na rzeczywiste miejsca zamieszkania i zakłady, stosując w każdej relacji model grawitacyjny. Przydział jest dokładny względem kwot, nie względem surowej macierzy historycznej. Raport pokazuje cele i odchylenia. Po aktualizacji należy ponownie wygenerować podróże. Relacje poza regionem są raportowane, nie przypisujemy sztucznych miejsc docelowych. Dane NSP dotyczą pracowników, a nie codziennych podróży ani środka transportu.
