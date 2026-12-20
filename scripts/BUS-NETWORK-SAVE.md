# Zapisywanie dużych sieci autobusowych

`/api/bus-network.php` przyjmuje zwykły JSON (w tym ze starszej, otwartej
karty) do 128 MiB albo `application/gzip` do 96 MiB na łączu i 128 MiB po
dekompresji. Nowy klient kompresuje zapisy od 1 MiB, gdy przeglądarka
obsługuje CompressionStream i kompresja daje mniejszy plik. Surowe dane
pozostają dostępne jako kopia awaryjna. W przypadku HTTP 415 klient
ponawia zapis bez kompresji; konfliktu rewizji ani niejednoznacznego błędu
sieciowego nie ponawia automatycznie.

Serwer wykonuje kontrolę formatu i składa dokument JSONB w PostgreSQL,
zamiast materializować duże tablice numeryczne w PHP. Tabela tymczasowa
istnieje jedynie w transakcji bieżącej sesji i jest usuwana przy COMMIT
lub ROLLBACK. Użytkownik bazy musi mieć standardowe uprawnienie TEMP do
bazy (domyślnie przyznane PUBLIC). Nie ma migracji trwałych tabel.
Nadal obowiązuje kontrola CSRF, blokada zapisu dla konkretnego
użytkownika oraz sprawdzenie oczekiwanej rewizji.
Serwer podnosi niższy limit pamięci PHP do 384 MiB na czas żądania,
jeśli konfiguracja PHP pozwala. Nie zmienia wyższego limitu.
Zewnętrzne limity reverse proxy pozostają niezależne.

## Odzyskanie zapisu ze starej karty

1. Nie odświeżać. Pobrać „Pobierz niezapisaną sieć JSON”.
2. Wdrożyć kod, sprawdzić `php -l www/api/bus-network.php`.
3. W starej karcie spróbować „Ponów zapis”. Stara karta używa zwykłego JSON,
   więc zewnętrzny limit HTTP może nadal zablokować bardzo dużą sieć.
4. Wtedy dopiero po zabezpieczeniu pliku odświeżyć i wybrać „Wczytaj projekt
   sieci (JSON)”. Nowa karta użyje gzip. Jeżeli plik lub zapisywane dane
   przekraczają 128 MiB, potrzebne będzie osobne zwiększenie limitu albo
   zapis w częściach.

Test przeglądarkowej kompresji i integralności ponad 32 MB:
```sh
node --test tests/test_network_save.cjs
```
