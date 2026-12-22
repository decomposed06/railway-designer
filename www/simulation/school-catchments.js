/* Address-based public primary school catchments. Source: Strzegom council
 * resolution 34/19 (2019), DUW 2019 poz. 3122. Rules are address facts, not
 * estimates of actual attendance. Overlaps are shared equally. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.schoolCatchments=api})(typeof globalThis==='object'?globalThis:this,function(){
 'use strict';
 const VERSION=3;
 const documents={
  '0221053':{name:'Głuszyca',source:'Uchwała IX/68/2019 z 25.04.2019',url:'https://www.bip.gluszyca.pl/upload/upload/rm_2018_2023/uchwa%C5%82y/Uchwa%C5%82a%20Nr%20IX.68.2019.pdf'},
  '0219063':{name:'Strzegom',source:'Uchwała 34/19 z 24.04.2019',url:'https://cdn02.sulimo.pl/media/userfiles/strzegom.pl.2/Aktualnosci/2019/08/b2a6a40831ded12bc27953a6af2ade3b.pdf'},
  '0265011':{name:'Wałbrzych',source:'Uchwała VII/73/19 z 28.03.2019',url:'https://bip.um.walbrzych.pl/attachments/download/27291'},
  '0219011':{name:'Świdnica',source:'Projekt załącznika XXIII/7 (2026), przyjęta uchwała XXIII/205/26; niezweryfikowany tekst końcowy załącznika',url:'https://radamiejska.um.swidnica.pl/attachments/article/691/07_XXIII_7_projekt%20uchwa%C5%82y.pdf'}
 };
 const norm=s=>String(s||'').toLowerCase().replace(/ł/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const street=s=>norm(s).replace(/^ul(?:ica)? /,'').replace(/^al(?:eja)? /,'aleja ').replace(/^pl(?:ac)? /,'plac ').replace(/^(gen|generala) /,'').replace(/^(ks|ksiedza) /,'ks ').replace(/^(sw|swietego|swietej) /,'sw ').replace(/^(kard|kardynala) /,'kard ').replace(/^(plac )?boh(?:aterow)? /,'$1bohaterow ').replace(/^(\d+)([a-z])/,'$1 $2');
 const rules=[];
 function streets(id,list){for(const aliases of list.split(';'))rules.push({municipality:'0219063',id,locality:'Strzegom',streets:aliases.split('|')});}
 function range(id,locality,name,min,max){rules.push({municipality:'0219063',id,locality,...(name?{streets:name.split('|')}:{}),min,max});}
 function places(id,list){for(const locality of list.split(';'))rules.push({municipality:'0219063',id,locality});}
 streets('27105','Agatowa;Ametystowa;Bazaltowa;Bukowa;Fryderyka Chopina|F. Chopina|Chopina;Cicha;Ceglana;Dębowa;Dworcowa;Fiołkowa;Granitowa;Jaśminowa;Kalcytowa;Kasztanowa;Klonowa;Jana Kochanowskiego|J. Kochanowskiego|Kochanowskiego;Kolejowa;Kwarcowa;Legnicka;Adama Mickiewicza|A. Mickiewicza|Mickiewicza;Mostowa;Niecała;Ofiar Katynia;Promenada;Kazimierza Pułaskiego|K. Pułaskiego|Pułaskiego;Mikołaja Reja|M. Reja|Reja;Różana;Rzeźnicza;Władysława Sikorskiego|Wł. Sikorskiego|Sikorskiego;Skalna;Sosnowa;Leopolda Staffa|L. Staffa|Staffa;Wałowa;Wincentego Witosa|W. Witosa|Witosa;Stanisława Wyspiańskiego|S. Wyspiańskiego|Wyspiańskiego');
 range('27105','Strzegom','Aleja Wojska Polskiego',27,null);range('27105','Strzegom','Tadeusza Kościuszki|T. Kościuszki|Kościuszki',36,null);places('27105','Wieśnica');
 streets('25203','Bracka;Brzegowa;Brzozowa;Bohaterów Getta;Czarna;Dolna;Familijna;Górnicza;Jeleniogórska;Kamienna;Kasztelańska;Kopalniana;Krótka;Marii Konopnickiej|M. Konopnickiej|Konopnickiej;Kwiatowa;Bolesława Limanowskiego|B. Limanowskiego|Limanowskiego;Malinowa;Milenijna;Miodowa;Ogrodowa;Olszowa;Parkowa;Pogodna;Potokowa;Marszałka Józefa Piłsudskiego|Marszałka J. Piłsudskiego|Józefa Piłsudskiego|Piłsudskiego;Polna;Słoneczna;Stefana Starzyńskiego|S. Starzyńskiego|Starzyńskiego;Świętego Tomasza|Św. Tomasza;Wrzosowa;gen. Józefa Bema|gen. J. Bema|Bema;gen. Henryka Dembińskiego|gen. H. Dembińskiego|Dembińskiego;gen. Władysława Andersa|gen. W. Andersa|Andersa;Lipowa;Piekarnicza;Spokojna;Stawowa;Wydobywcza;Wałbrzyska;Słoneczne Ogrody;Widokowa;Źródlana');
 range('25203','Strzegom','Świdnicka',38,null);places('25203','Stawiska;Tomkowice;Granica;Godzieszówek');range('25203','Modlęcin',null,57,null);
 streets('26063','Armii Krajowej;Mordechaja Anielewicza|M. Anielewicza|Anielewicza;Agrestowa;3 Maja;Bankowa;Brzoskwiniowa;Ceglana;Czerwonego Krzyża;Jarosława Dąbrowskiego|J. Dąbrowskiego|Dąbrowskiego;Gronowska;Jagodowa;Koszarowa;Kościelna;Księdza Prałata Stanisława Siwca|ks. prałata Stanisława Siwca;Leśna;Morska;Jana Matejki|J. Matejki|Matejki;Niepodległości;Ignacego Jana Paderewskiego|I. J. Paderewskiego|Paderewskiego;Plac Jana Pawła II;Porzeczkowa;Poziomkowa;Rybna;Rynek;Szarych Szeregów;Szkolna;Strzelnicza;Świętej Anny|Św. Anny;Świętej Jadwigi|Św. Jadwigi;Świętego Jana|Św. Jana;Wesoła;Wodna;Wolska;Wspólna;Winogronowa;Zielona');
 // Literal wording: "od numeru 26", not inferred to mean "do 26".
 range('26063','Strzegom','Aleja Wojska Polskiego',26,null);range('26063','Strzegom','Tadeusza Kościuszki|T. Kościuszki|Kościuszki',null,35);range('26063','Strzegom','Świdnicka',null,37);places('26063','Morawa;Międzyrzecze;Skarżyce;Żółkiewka');
 places('122365','Jaroszów;Rusko;Bartoszówek');places('122363','Goczałków;Goczałków Górny;Graniczna;Rogoźnica');places('122437','Stanowice;Grochotów');places('25989','Olszany');range('25989','Modlęcin',null,null,56);places('25130','Kostrza;Żelazów');

 // Wałbrzych: signed annex VII/73/19; Świdnica: 2026 council project annex.
 // Explicit ranges preserve gaps and overlaps rather than inventing assignments.
 const cityNames={'0265011':'Wałbrzych','0219011':'Świdnica'};
 function cityStreets(municipality,id,list){for(const name of list.split(';'))rules.push({municipality,id,locality:cityNames[municipality],streets:name.split('|')});}
 cityStreets('0265011','133644',"Piotra Czajkowskiego;Marii Konopnickiej;Andrzeja Wajdy;Bolesława Limanowskiego;Nowy Świat;Adama Pługa;Pl. Teatralny;Gen.Józefa Zajączka;Jagiellońska;Łukowa;Zacisze;Stefana Okrzei;Poleska;Garbarska;Św. Jadwigi;Juliusza Kossaka;Kościelna;Pl. Kościelny;Kasztanowa;Książęca;Jana Matejki;Młynarska;Niska;Józefa Pankiewicza;Przemysłowa;Straży Pożarnej;Południowa;Plac. Boh.Pracy;Pszczyńska;Plac Solidarności;Jana Skrzetuskiego;Zamkowa;Dojazdowa;Skarżyska;Piusa Welońskiego");
 cityStreets('0265011','5076',"Krzysztofa Kamila Baczyńskiego;Boczna;Boh. Getta;Brygady Górniczej;Bukietowa;Bukowa;Ignacego Daszyńskiego;Monte Casino;Stanisława Dubois;Ireny Grabowskiej;Kątowa;Komuny Paryskiej;Kopalniana;Janusza Korczaka;3 Maja;Iwana Miczurina;Miła;Miłosna;Gabriela Narutowicza;Witolda Oruby;Piękna;Pionierów;Prosta;Przyjaciół Żołnierza;Spacerowa;Szarych Szeregów;Melchiora Wańkowicza;Wiejska;Źródlana;Okólna");
 cityStreets('0265011','6751',"Maurycego Beniowskiego;Pl. A. Czeredziaka;Wojciecha Drzymały;Juliana Fałata;Gdyńska;Gołębia;Górna;Górnicza;Handlowa;Hutnicza;Internatowa;Jana Kasprowicza;Kaszubska;Katowicka;Jana Kochanowskiego;Kosynierów;Władysława Łokietka;Małopolska;Modlińska;Władysława Niegolewskiego;Niepodległości;Nowy Dom;Okrężna;Piastowska;Podmiejska;Pohulanka;Józefa Poniatowskiego;Poznańska;Ptasia;Przeskok;Władysława Reymonta;Henryka Siemiradzkiego;Marii Skłodowskiej-Curie;Słowiańska;Słowicza;Sowia;Spadzista;Władysława Syrokomli;Szkolna;Tatrzańska;Kazimierza Tetmajera;Tunelowa;Wałbrzyska;Wąska;Weteranów;Wronia;Wylotowa;Żelazna");
 cityStreets('0265011','8764',"Jasna;Plac H. Kołłątaja;Kolejowa;Kraka;Ludowa;Piaskowa;Piasta;Ratuszowa;Mikołaja Reja;Ruchu Oporu;Smocza;Mariana Szei;Szewska;Wolności;Ludwika Solskiego;Mazowiecka;Przebieg;Graniczna;Lubelska;Browarna;Raciborska;Marcina Kasprzaka;św. Jerzego");
 cityStreets('0265011','11034',"Ludwika Beethovena;Dąbrowiecka;Dworcowa;Thomasa Alvy Edisona;Glinicka;Bartosza Głowackiego;Koszarka;Józefa Ignacego Kraszewskiego;Królewiecka;Bolesława Krzywoustego;Leśna;Mieroszowska;Słoneczna;Cicha;Rolnicza;Mączna");
 cityStreets('0265011','9671',"Tadeusza Boya-Żeleńskiego;Władysława Broniewskiego;Józefa Chełmońskiego;Konstantego Ildefonsa Gałczyńskiego;Główna;Ludwika Hirszfelda;Doktora Judyma;Zygmunta Krasińskiego;Tadeusza Gajcego;Janusza Kusocińskiego;Kornela Makuszyńskiego;Zofii Nałkowskiej;Obrońców Westerplatte;Mariana Orłowicza;Alfreda Sokołowskiego;Leonida Teligi;Mieszka I;Ludwika Pasteura;Piętnastolecia;Leona Wyczółkowskiego;Jana Długosza;Gen. Stefana Grota Roweckiego;Porcelanowa;Szlifierska;Tysiąclecia;Prymasa Stefana Wyszyńskiego");
 cityStreets('0265011','8822',"Gwarków;II Armii;Św. Barbary;Henri Barbusse´a;Brzozowa;Cmentarna;Pl. M. Darowskiej;Artura Grottgera;Aleksandra Hercena;Henryka Jordana;Św. Józefa;Bronisława Kani;Kolejarska;Marcelego Karkonoska;Ignacego Krasickiego;Kresowa;Krótka;Krzywa;Kuźnicka;Lipowa;Emilii Plater;Władysława Grabskiego;Aleksandra Puszkina;Racławicka;Rynkowa;Izerska;Skalista;Sportowa;Stroma;Pl. H. Sucharskiego;Sztygarska;Karola Szymanowskiego;Średnia;Widok;Wschodnia;Zachodnia");
 cityStreets('0265011','10794',"Azaliowa;Basztowa;Blankowa;Szymona Fabiana;Grodzka;Hetmańska;Husarska;Jana Pawła II;Jaworowa;Jeździecka;Kasztelańska;Lisia;Lubiechowska;Łowiecka;Nowa;Makowa;Piastów Śląskich;Aleja Podwale;Poselska;Równoległa;Uczniowska;Henryka Wieniawskiego;Wilcza;Wincentego Witosa;Zdrojowa;Marii Dąbrowskiej;Dębowa;Jurija Gagarina;Kamienna;Klonowa;Książańska;Kwiatowa;Łączna;Rzeczna;Zakole;Jeżynowa");
 cityStreets('0265011','6924',"Ceglana;Karola Chodkiewicza;Głuszycka;Pl. Górnika;Jodłowa;Kaliska;Kamieniecka;Jana Karłowicza;Stanisława Kazury;Kłodzka;Andrzeja Kmicica;Kolonia Trzech Róż;Kombatantów;Malinowa;Noworudzka;Osiedle Górnicze;Pomorska;Kazimierza Pułaskiego;Przywodna;Radomska;Różana;Ayrtona Senny;Strzegomska;Tadeusza Sygietyńskiego;Szczecińska;Świerkowa;Truskawkowa;Warmińska;Wiosenna;Zagórzańska;Złota;Gustawa Morcinka;Wojciecha Bogusławskiego;Kręta;Karola Namysłowskiego;Michała Ogińskiego;Olimpijska;Żytnia");
 cityStreets('0265011','9026',"Adama Asnyka;Bałtycka;Fryderyka Chopina;Ciechocińska;Aleksandra Fredry;Harcerska;Inwalidów Wojennych;Władysława Jagiełły;Jesienna;Kolonialna;Pl. Konstytucji 3 Maja;Pl. Powstańców Warszawy;Krynicka;Stanisława Kubeckiego;Franciszka Langera;Antoniego Madalińskiego;Nowowiejska;Nałęczowska;Elizy Orzeszkowej;Osiedleńców;Ignacego Paderewskiego;Jana Pietrusińskiego;Marszałka Józefa Piłsudskiego;Pl. W. Pola;Polna;Bolesława Prusa;Psie Pole;Rymanowska;Samosierry;Pl. Stanisława Skarżyńskiego;Solecka;Stara;Stanisława Staszica;Andrzeja Struga;Ślepa;Truskawiecka;Ustroń;Pl. Wojska Polskiego;Żegiestowska;Żwirki i Wigury");
 cityStreets('0265011','11065',"Forteczna;Palisadowa;Senatorska");
 cityStreets('0265011','9202',"Aptekarska;Norberta Barlickiego;Jana Brzechwy;Czerwonego Krzyża;Romana Dmowskiego;Drohobycka;Gdańska;Jana Kilińskiego;Mikołaja Kopernika;Tadeusza Kościuszki;Lotników;Pl. Magistracki;Mała;Masarska;Michała Ossowskiego;Al. Puchalskiego;Rycerska;Rynek;Henryka Sienkiewicza;Juliusza Słowackiego;Spokojna;Andrzeja Szmidta;Szpitalna;Pl. Tuwima;Romualda Traugutta;Stanisława Wyspiańskiego;Al. Wyzwolenia;Zakopiańska;Bolesława Chrobrego;Nowogrodzka;Jana Zamoyskiego;Stanisława Żółkiewskiego;Stefana Czarnieckiego;Tadeusza Rejtana;Stanisława Kunickiego");
 cityStreets('0265011','9506',"Piotra Bardowskiego;Józefa Bema;Tytusa Chałubińskiego;Pl. Gedymina;Głogowska;Św. Kingi;Kujawska;Kuracyjna;Kurpiowska;Guglielmo Marconiego;Obrońców Pokoju;Wojciecha Oczki;Osiedle Robotnicze;Parkowa;Pocztowa;Poprzeczna;Przechodnia;Starachowicka;Sudecka;Józefa Sułkowskiego;Śląska;Uzdrowiskowa;Węglowa;Wysoka;Pl. Zawiszy Czarnego;Stefana Żeromskiego;Żołnierska;Braci Śniadeckich;Legnicka");
 cityStreets('0265011','10999',"Beskidzka;Rodziny Burczykowskich;Czesława Miłosza;Grzybowa;Mariana Jachimowicza;Joachima Lelewela;Pl. Lelewela;Jacka Malczewskiego;Piotra Michałowskiego;Cypriana Kamila Norwida;Odlewnicza;Ogrodowa;Władysława Orkana;Romana Piotrowskiego;Pogodna;Proletariacka;Prostopadła;Przelotowa;Tadeusza Różewicza;Robotnicza;Sadowa;Sosnowa;Stacyjna;Osiedle Stare;Środkowa;Traktorzystów;Warszawska;Wesoła;Wiśniowa;Zielona;Czereśniowa;Brzoskwiniowa;Orzechowa");
 cityStreets('0219011','87833',"Akacjowa;Aleja Colgate;gen. Władysława Andersa;Galla Anonima;Księdza Prałata Dionizego Barana;Księcia Henryka Brodatego;Częstochowska;Jana Długosza;Esperantystów;Władysława Hermana;Księżnej Jadwigi Śląskiej;Kazimierza Wielkiego;Krakowska;Bolesława Krzywoustego;Księcia Bernarda;Władysława Łokietka;Karola Miarki;Juliana Ursyna Niemcewicza;Kazimierza Odnowiciela;Księcia Henryka Pobożnego;Bogusza Stęczyńskiego;Bolesława Śmiałego;Wadowicka;Willowa;Jana Wysockiego;Tadeusza Ząbka;Romana Zmorskiego");
 cityStreets('0219011','262303',"Armii Krajowej;Boczna;Księcia Bolka Świdnickiego;Bracka;Ceglana;gen. Augusta Emila Fieldorfa;gen. Tadeusza Bora Komorowskiego;Jagiellońska;Jaskółcza;Kanonierska;Oskara Kolberga;Kolejowa;Komunardów;Krucza;Leona Kruczkowskiego;Letnia;Gustawa Morcinka;Józefa Lompy;Mała;Tadeusza Michejdy;Ofiar Oświęcimskich;gen. Leopolda Okulickiego;Wincentego Pola;Adama Prażmowskiego;Poznańska;gen. Stefana Grota Roweckiego;Sarnia;Słowicza;Sowia;Marii Skłodowskiej-Curie;Spacerowa;Stanisława Staszica;Sybiraków;Juliusza Słowackiego;Szczęśliwa;Tenisowa;Lwa Tołstoja;gen. Michała 4 Tokarzewskiego-Karaszewicza;Wałowa;Wilcza;Zwierzyniecka");
 cityStreets('0219011','86341',"gen. Józefa Bema;Jarosława Dąbrowskiego;Deszczowa;gen. Jakuba Jasińskiego;Gwiaździsta;Klimatyczna;Księżycowa;Marii Kunic;gen. Mariana Langiewicza;Karola Marcinkowskiego;pl. Józefa Piłsudskiego;Emilii Plater;Podmiejska;Pogodna;Potokowa;Ignacego Prądzyńskiego;Promienna;Jana Riedla;Mieczysława Kozara Słobódzkiego;Józefa Longina Sowińskiego;Strzegomska;Tęczowa;Ludwika Waryńskiego;Jerzego Leonarda Webera;Walerego Wróblewskiego;kard. Stefana Wyszyńskiego;Zorzy Polarnej");
 cityStreets('0219011','86800',"Agrestowa;Bystrzycka;Cicha;Czereśniowa;Dębowa;Działkowa;Francuska;Hodowlana;Inżynierska;Izerska;Jodłowa;Franciszka Jarzyny;Karkonoska;Kasztanowa;Kątna;Jana Kilińskiego;Kliczkowska;Klonowa;Hugona Kołłątaja;Mikołaja Kopernika;Krótka;Malinowa;Metalowców;Mieszka I;Miłego Dnia;Morelowa;Nadbrzeżna;Ogrodowa;Okrężna;pl. Wolności;Przedwiośnie;Przelotowa;Pusta;Robotnicza;Rolnicza;Równa;Rzeźnicza;Piotra Skargi;Składowa;Słoneczna;Sowiogórska;Stalowa;Strzelińska;Sudecka;Towarowa;Warszawska;Wąska;Westerplatte;Wierzbowa;Wiosenna;Wiśniowa;Wincentego Witosa;Wodna;Zacisze;Zakole;Zygmuntowska");
 cityStreets('0219011','88254',"al. Brzozowa;al. Goplany;Biberaska;Bobrzańska;Jana Boduena de Cortenay;św. Brata Alberta;Władysława Broniewskiego;Chłopska;Fryderyka Chopina;Chorwacka;Bronisława Czecha;Czeska;Gajowa;Bartosza Głowackiego;Główna;Inwalidów Wojennych;Jałowcowa;Jarzębinowa;Jesienna;Jana Kochanowskiego;Janusza Korczaka;Tadeusza Kościuszki;Ignacego Krasickiego;Janusza Kusocińskiego;Lechicka;Legii Nadwiślańskiej;Leśna;Łąkowa;5 Łużycka;Heleny Marusarzówny;Adama Mickiewicza;Miernicza;Modrzewiowa;Stanisława Moniuszki;Nad Tamą;Nasypowa;Niecała;Cypriana Kamila Norwida;Ignacego Paderewskiego;Piaskowa;Piękna;Polna Droga;Poprzeczna;Przyjaźni;Rzemieślnicza;Sadowa;Serbska;Słowiańska;Sosnowa;Feliksa Stamma;Karola Szymanowskiego;Ślężańska;Świerkowa;Świętojańska;Torowa;Trzeboszańska;Wielecka;Wrzosowa;Zachodnia;Zielona;Żwirki i Wigury");
 cityStreets('0219011','87402',"Basztowa;Bocheńska;Bohaterów Getta;Budowlana;Bolesława Chrobrego;Fabryczna;Folwarczna;Franciszkańska;Gdyńska;Grodzka;Hetmańska;Husarska;Jagienki;Marii Konopnickiej;Kosynierów;Kościelna;Kotlarska;Józefa Ignacego Kraszewskiego;Kręta;Księżnej Agnieszki;Licznikowa;Lwowska;Łączna;Łukowa;1 Maja;Mazowiecka;Mennicka;Muzealna;Pafalu;Pańska;Parkowa;pl. Kombatantów;pl. Pokoju;pl. św. Małgorzaty;Podchorążych;Podolska;Przechodnia;Przemysłowa;Kazimierza Pułaskiego;Rotmistrza Witolda Pileckiego;Mikołaja Reja;Rynek;Saperów;Sienna;Siostrzana;Szarych Szeregów;Szpitalna;Środkowa;Teatralna;Ułańska;Wesoła;Wewnętrzna;Wileńska;Stanisława Wokulskiego;Wołyńska;Wrocławska;Zagłoby;Zamkowa");
 cityStreets('0219011','88531',"al. Niepodległości;Bokserska;Czarna Droga;Czwartaków;Daleka;Długa;Dworcowa;Garbarska;Klasztorna;Kwiatowa;Joachima Lelewela;Lipowa;8 Maja;Jana Matejki;Nauczycielska;Piekarska;Pionierów Ziemi Świdnickiej;pl. 1000-lecia Państwa Polskiego;pl. Michała Drzymały;pl. Grunwaldzki;pl. Jana Pawła II;pl. Ludowy;pl. Wojska Polskiego;Różana;Rycerska;Sportowa;Spółdzielcza;Sprzymierzeńców;Stawki;Świętokrzyska;Romualda Traugutta;Trybunalska;Stanisława Wyspiańskiego;Zaułek Kupiecki;Stefana Żeromskiego");
 // Obvious transcription errors in Wałbrzych: Świdnica → Świdnicka, od 1 nr 10 → 1–10.
 for(const [municipality,id,name,min,max,parity] of [
  ["0265011","133644","Piotra Skargi",null,22,null],
  ["0265011","133644","1Maja",null,41,null],
  ["0265011","133644","Stanisława Moniuszki",null,36,0],
  ["0265011","133644","Stanisława Moniuszki",null,41,1],
  ["0265011","133644","Piotra Wysockiego",1,10,null],
  ["0265011","5076","Gen. Władysława Andersa",130,null,null],
  ["0265011","5076","Jarosława Dąbrowskiego",19,null,1],
  ["0265011","5076","Jarosława Dąbrowskiego",10,null,0],
  ["0265011","6751","Adama Mickiewicza",28,null,0],
  ["0265011","6751","Adama Mickiewicza",39,null,1],
  ["0265011","6751","Podgórska",27,null,1],
  ["0265011","6751","Podgórska",26,null,0],
  ["0265011","6751","Piotra Skargi",23,null,null],
  ["0265011","6751","Świdnicka",1,100,null],
  ["0265011","8764","Gen. Władysława Andersa",1,129,null],
  ["0265011","8764","Jarosława Dąbrowskiego",1,17,1],
  ["0265011","8764","Jarosława Dąbrowskiego",2,8,0],
  ["0265011","8764","Piotra Wysockiego",11,null,null],
  ["0265011","11034","Stanisława Moniuszki",43,null,1],
  ["0265011","11034","Stanisława Moniuszki",38,null,0],
  ["0265011","11034","Podgórska",1,25,null],
  ["0265011","9671","Długa",41,null,null],
  ["0265011","9671","Ksawerego Dunikowskiego",1,23,1],
  ["0265011","9671","Ksawerego Dunikowskiego",2,12,0],
  ["0265011","9671","Topolowa",16,null,null],
  ["0265011","8822","1 Maja",62,null,null],
  ["0265011","10794","Topolowa",1,15,null],
  ["0265011","10794","Wrocławska",122,null,0],
  ["0265011","10794","Wrocławska",167,null,1],
  ["0265011","6924","Bystrzycka",1,9,null],
  ["0265011","6924","11 Listopada",17,null,1],
  ["0265011","6924","11 Listopada",12,null,0],
  ["0265011","6924","Świdnicka",101,null,null],
  ["0265011","6924","Stefana Batorego",72,null,0],
  ["0265011","6924","Stefana Batorego",71,null,1],
  ["0265011","9202","Stefana Batorego",null,70,0],
  ["0265011","9202","Stefana Batorego",null,69,1],
  ["0265011","9202","Adama Mickiewicza",null,26,0],
  ["0265011","9202","Adama Mickiewicza",null,37,1],
  ["0265011","9506","Armii Krajowej",1,85,1],
  ["0265011","9506","Armii Krajowej",2,72,0],
  ["0265011","9506","11 Listopada",1,15,1],
  ["0265011","9506","11 Listopada",2,10,0],
  ["0265011","9506","Giserska",null,10,null],
  ["0265011","10999","Długa",1,39,null],
  ["0265011","10999","Ksawerego Dunikowskiego",25,null,1],
  ["0265011","10999","Ksawerego Dunikowskiego",14,null,0],
  ["0265011","10999","Giserska",12,null,null],
  ["0265011","10999","Wrocławska",2,120,0],
  ["0265011","10999","Wrocławska",1,165,1],
  ["0219011","87833","Komunalna",19,null,1],
  ["0219011","87833","Waleriana Łukasińskiego",42,null,null],
  ["0219011","262303","Ludwika Krzywickiego",1,9,1],
  ["0219011","262303","gen. Władysława Sikorskiego",2,6,0],
  ["0219011","262303","gen. Władysława Sikorskiego",1,23,1],
  ["0219011","262303","Wschodnia",40,50,0],
  ["0219011","262303","Wschodnia",33,41,1],
  ["0219011","262303","Ludwika Zamenhofa",null,null,1],
  ["0219011","86341","gen. Władysława Sikorskiego",42,null,0],
  ["0219011","86341","gen. Władysława Sikorskiego",27,null,1],
  ["0219011","86341","Ludwika Zamenhofa",null,null,0],
  ["0219011","86800","Kraszowicka",null,30,0],
  ["0219011","86800","Kraszowicka",null,19,1],
  ["0219011","88254","Kraszowicka",32,null,0],
  ["0219011","88254","Kraszowicka",21,null,1],
  ["0219011","88254","Ludwika Krzywickiego",2,8,0],
  ["0219011","88254","Ludwika Krzywickiego",11,19,1],
  ["0219011","88254","Śląska",38,null,null],
  ["0219011","88254","Wałbrzyska",10,null,null],
  ["0219011","88254","Wschodnia",2,38,0],
  ["0219011","88254","Wschodnia",1,31,1],
  ["0219011","87402","Komunalna",null,6,0],
  ["0219011","87402","Komunalna",null,17,1],
  ["0219011","87402","Waleriana Łukasińskiego",null,41,null],
  ["0219011","88531","Śląska",null,37,null],
  ["0219011","88531","Wałbrzyska",null,9,null]
 ])rules.push({municipality,id,locality:cityNames[municipality],streets:[name],min,max,parity});
 // Głuszyca: the 2019 annex includes only SP2 and SP3.
 function gluszycaStreets(id,locality,list){for(const name of list.split(';'))rules.push({municipality:'0221053',id,locality,streets:name.split('|')});}
 gluszycaStreets('68582','Głuszyca','11-go Listopada|11 Listopada;Bohaterów Getta;Bolesława Chrobrego|Chrobrego;Dąbrowskiego|Jarosława Dąbrowskiego|Jana Henryka Dąbrowskiego;Górnośląska;Mazurska;Niecała;Ogrodowa;Parkowa;Piastowska;Pomorska;Przemysłowa;Sienkiewicza|Henryka Sienkiewicza;Słoneczna');
 gluszycaStreets('68582','Grzmiąca','Górska;Spółdzielców;Turystyczna;Wiejska;Zdrojowa');
 gluszycaStreets('68585','Głuszyca','Cmentarna;Częstochowska;Dolna;Gdańska;Górna;Grunwaldzka;Kolejowa;Kościuszki|Tadeusza Kościuszki;Lawendowa;Leśna;Łomnicka;Łukasiewicza|Ignacego Łukasiewicza;Pionierów;Tulipanowa;Warszawska;Włókniarzy;Wysoka');
 gluszycaStreets('68585','Głuszyca Górna','Dworcowa;Graniczna;Kłodzka;Zielona');
 gluszycaStreets('68585','Grzmiąca','Lipowa');
 gluszycaStreets('68585','Kolce','Pamięci Narodowej');
 gluszycaStreets('68585','Łomnica','Jeżynowa;Sudecka;Trzy Strugi;Ustronie');
 gluszycaStreets('68585','Sierpnica','Świerkowa;Widok');
 // Explicit local correction; do not suppress a similarly named school
 // in another municipality or an unrelated generator at the old building.
 function isClosedSchool(t,municipality){
  const m=String(municipality||t.municipality||'').replace(/[45]$/,'3'),n=norm(t.name);
  if(m!=='0221053'&&!(!m&&(/\bgluszyc[ay]\b/.test(n)||/^gluszyca(?: gorna)?$/.test(norm(t.locality)))))return false;
  return /\b(?:szkola podstawowa|sp|psp)\s*(?:(?:nr|numer)\s*)?(?:1|i)\b/.test(n)||
   (/^(?:szkola|szkola podstawowa|school)?$/.test(n)&&street(t.street)==='klodzka'&&/^103(?:\/0)?$/.test(String(t.house||'')));
 }
 const indexed=new Map();
 for(const r of rules){
  const k=r.municipality+'|'+norm(r.locality);
  if(!indexed.has(k))indexed.set(k,new Map());
  const group=indexed.get(k);
  for(const name of r.streets?.map(street)||['*']){
   if(!group.has(name))group.set(name,[]);
   group.get(name).push(r);
  }
 }
 function lookup(municipality,tags={}){
  const place=norm(tags['addr:place']),city=norm(tags['addr:city']);
  if(/^022105[45]$/.test(municipality))municipality='0221053';
  const local=indexed.get(municipality+'|'+place);
  if(municipality==='0221053'&&place&&!local)return [];
  const group=local||indexed.get(municipality+'|'+city)|| (cityNames[municipality]&&indexed.get(municipality+'|'+norm(cityNames[municipality])));
  const s=street(tags['addr:street']);
  // Some village buildings carry the postal town as addr:city. Match a
  // uniquely assigned street in Głuszyca only when addr:place is absent.
  if(municipality==='0221053'&&!place&&(!city||city==='gluszyca')&&(!group||!group.has(s))&&s){
   const ids=new Set(rules.filter(r=>r.municipality===municipality&&r.streets?.some(n=>street(n)===s)).map(r=>r.id));
   if(ids.size===1)return [...ids];
  }
  if(!group)return [];
  const raw=String(tags['addr:housenumber']||'').trim(),number=/^\d+[a-zA-Z]?(?:\/\d+[a-zA-Z]?)?$/.test(raw)?Number(raw.match(/^\d+/)[0]):null;
  const candidates=[...(group.get(s)||[]),...(group.get('*')||[])];
  return [...new Set(candidates.filter(r=>((r.min==null&&r.max==null&&r.parity==null)||(number!==null&&(r.min==null||number>=r.min)&&(r.max==null||number<=r.max)&&(r.parity==null||number%2===r.parity)))).map(r=>r.id))].sort();
 }
 function householdWeights({features,homes,center,key,locate,settlements=[],distance=()=>Infinity}){
  // In villages the resolution assigns an entire locality. If a residential
  // building has no locality tag, infer it from the nearest mapped settlement
  // in the same municipality, never infer a numbered street/house range.
  const placesByMunicipality=new Map(),unlocatedPlaces=[];
  for(const s of settlements){if(!s.p||!s.name)continue;const m=String(locate(s.p)||'').replace(/[45]$/,'3');if(!m){unlocatedPlaces.push(s);continue}if(!documents[m]||cityNames[m])continue;if(!placesByMunicipality.has(m))placesByMunicipality.set(m,[]);placesByMunicipality.get(m).push(s)}
  function inferred(m,p,tags){
   const explicit=norm(tags['addr:place']||tags['addr:city']);
   if(explicit&&explicit!=='strzegom')return [];
   if(explicit==='strzegom'&&tags['addr:street'])return [];
   let best=null,dd=2.5;
   for(const s of [...(placesByMunicipality.get(m)||[]),...unlocatedPlaces]){const d=distance(p,s.p);if(d<dd){dd=d;best=s}}
   if(!best||!['village','hamlet'].includes(best.kind))return [];
   const group=indexed.get(m+'|'+norm(best.name));
   return [...new Set((group?.get('*')||[]).filter(r=>r.min==null&&r.max==null&&r.parity==null).map(r=>r.id))].sort();
  }
  const weights=new Map(),stats={residents:0,matchedResidents:0,overlapResidents:0,inferredResidents:0,unknownResidents:0,documents:Object.values(documents)};
  for(const f of features){const n=Number(f.properties?.residents)||0,p=center(f);if(n<=0||!p)continue;const h=homes.get(key(p));if(!h)continue;const municipality=String(f.properties?.municipality||locate(p)||'').replace(/[45]$/,'3');if(!documents[municipality])continue;
   stats.residents+=n;const tags=f.properties?.tags||{};let ids=lookup(municipality,tags);if(!ids.length){ids=inferred(municipality,p,tags);if(ids.length)stats.inferredResidents+=n}if(!ids.length){stats.unknownResidents+=n;continue;}
   stats.matchedResidents+=n;if(ids.length>1)stats.overlapResidents+=n;
   if(!weights.has(h))weights.set(h,new Map());const w=weights.get(h);for(const id of ids)w.set(id,(w.get(id)||0)+n/ids.length);
  }
  return {weights,stats};
 }
 return {VERSION,documents,lookup,householdWeights,isClosedSchool};
});
