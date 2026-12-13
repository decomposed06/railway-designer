# Architektura

Dwa niezależne moduły w `www/railway/` i `www/simulation/`. Strona główna wybiera moduł. Istniejące API NMT i cache pozostają bez zmian. `src/Railway`, `src/Simulation`, `src/Common` są miejscami na przyszły kod serwerowy.

## Symulacja

Pierwsze miasto: Wałbrzych. Model syntetycznych mieszkańców, gospodarstw domowych, celów podróży (szkoła, szpital, przychodnia, sklep, przedszkole, praca), harmonogramów i wyboru połączeń. Preferencje zależne od wieku są hipotezami do kalibracji, nie ustalonymi danymi. Docelowo import OSM, GUS i badań ruchu; rozkłady, przesiadki, potoki i porównania wariantów. Dane miasta w `data/walbrzych/`. Silnik niezależny od miasta. PostgreSQL/PostGIS rozważane, nie wymagane na tym etapie.
