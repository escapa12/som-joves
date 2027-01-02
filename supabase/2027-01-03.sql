-- Som joves: Superdiumenge del 3 de gener i Actualitat. Es pot executar més d'un cop; no esborra res.
begin;

-- Actualitat (from 2027-01-04, instead of Geografia). fins: last day it can be asked (who holds a post now).
create table if not exists tv_actualitat (id int primary key, q text not null, a text not null, w text[] not null, fins date);
alter table tv_general add column if not exists easy boolean not null default false; -- too easy: never asked
alter table tv_cultura add column if not exists easy boolean not null default false;

alter table tv_actualitat enable row level security;

insert into tv_general(id, q, a, w, easy) values
  (1, 'Quin element químic té el símbol «Fe»?', 'Ferro', array['Fluor', 'Fòsfor', 'Fermi']::text[], true),
  (2, 'Quants ossos té el cos humà adult?', '206', array['186', '256', '306']::text[], true),
  (3, 'Qui va escriure «Tirant lo Blanc»?', 'Joanot Martorell', array['Ramon Llull', 'Ausiàs March', 'Jacint Verdaguer']::text[], false),
  (4, 'Qui va escriure «Canigó»?', 'Jacint Verdaguer', array['Àngel Guimerà', 'Joan Maragall', 'Mercè Rodoreda']::text[], false),
  (5, 'Qui va escriure «La plaça del Diamant»?', 'Mercè Rodoreda', array['Caterina Albert', 'Montserrat Roig', 'Maria Aurèlia Capmany']::text[], false),
  (6, 'En quin any va caure el mur de Berlín?', '1989', array['1987', '1991', '1985']::text[], false),
  (7, 'Quin és el planeta més gran del sistema solar?', 'Júpiter', array['Saturn', 'Neptú', 'Urà']::text[], true),
  (8, 'Quin és el planeta més proper al Sol?', 'Mercuri', array['Venus', 'Mart', 'la Terra']::text[], true),
  (9, 'Quants jugadors té un equip de bàsquet a la pista?', '5', array['6', '7', '4']::text[], true),
  (10, 'Quantes Copes d''Europa / Champions té el Barça?', '5', array['4', '6', '3']::text[], true),
  (11, 'Qui va pintar el «Guernica»?', 'Pablo Picasso', array['Salvador Dalí', 'Joan Miró', 'Antoni Tàpies']::text[], true),
  (12, 'Qui va dissenyar el Park Güell?', 'Antoni Gaudí', array['Lluís Domènech i Montaner', 'Josep Puig i Cadafalch', 'Ildefons Cerdà']::text[], true),
  (13, 'Quina és, aproximadament, la velocitat de la llum?', '300.000 km/s', array['30.000 km/s', '3.000.000 km/s', '150.000 km/s']::text[], false),
  (14, 'Quin gas absorbeixen les plantes per fer la fotosíntesi?', 'Diòxid de carboni', array['Oxigen', 'Nitrogen', 'Metà']::text[], true),
  (15, 'Quin és l''òrgan més gran del cos humà?', 'La pell', array['El fetge', 'El cervell', 'L''intestí']::text[], false),
  (16, 'En quin any va arribar Colom a Amèrica?', '1492', array['1500', '1488', '1512']::text[], true),
  (17, 'En quin any es van fer els Jocs Olímpics de Barcelona?', '1992', array['1988', '1996', '1990']::text[], true),
  (18, 'Qui va formular la teoria de la relativitat?', 'Albert Einstein', array['Isaac Newton', 'Niels Bohr', 'Max Planck']::text[], true),
  (19, 'Quantes cordes té una guitarra clàssica?', '6', array['5', '7', '8']::text[], true),
  (20, 'Quin és el cim més alt de Catalunya?', 'Pica d''Estats', array['Puigmal', 'Aneto', 'Turó de l''Home']::text[], false),
  (21, 'Quin metall és líquid a temperatura ambient?', 'Mercuri', array['Plom', 'Estany', 'Alumini']::text[], false),
  (22, 'Quantes potes té una aranya?', '8', array['6', '10', '12']::text[], true),
  (23, 'Qui va guanyar el Mundial de futbol del 2010?', 'Espanya', array['Països Baixos', 'Alemanya', 'Brasil']::text[], true),
  (24, 'Qui va guanyar el Mundial de futbol del 2022?', 'Argentina', array['França', 'Croàcia', 'Marroc']::text[], true),
  (25, 'En quin esport ha destacat Marc Márquez?', 'Motociclisme', array['Fórmula 1', 'Ciclisme', 'Ral·li']::text[], true),
  (26, 'Quants minuts té un dia?', '1.440', array['1.240', '1.640', '1.400']::text[], true),
  (27, 'Quin és l''animal terrestre més ràpid?', 'El guepard', array['El lleó', 'L''antílop', 'La llebre']::text[], true),
  (28, 'Quina llengua té més parlants nadius al món?', 'Xinès mandarí', array['Anglès', 'Castellà', 'Hindi']::text[], true),
  (29, 'Quin compositor es va quedar sord en els seus darrers anys?', 'Beethoven', array['Mozart', 'Bach', 'Chopin']::text[], false),
  (30, 'Qui va escriure «Cien años de soledad»?', 'Gabriel García Márquez', array['Mario Vargas Llosa', 'Julio Cortázar', 'Isabel Allende']::text[], false),
  (31, 'Qui va escriure «1984»?', 'George Orwell', array['Aldous Huxley', 'Ray Bradbury', 'H. G. Wells']::text[], true),
  (32, 'On són les piràmides de Gizeh?', 'Egipte', array['Mèxic', 'Sudan', 'Líbia']::text[], true),
  (33, 'Quin és el símbol químic de l''or?', 'Au', array['Ag', 'Or', 'Go']::text[], true),
  (34, 'Quina vitamina fabrica la pell quan li toca el sol?', 'Vitamina D', array['Vitamina A', 'Vitamina C', 'Vitamina B12']::text[], true),
  (35, 'Quantes comarques té Catalunya?', '43', array['41', '42', '45']::text[], false),
  (36, 'En quin any es va acabar la Segona Guerra Mundial?', '1945', array['1944', '1946', '1939']::text[], true),
  (37, 'Qui va ser el primer home a trepitjar la Lluna?', 'Neil Armstrong', array['Buzz Aldrin', 'Iuri Gagarin', 'Michael Collins']::text[], true),
  (38, 'Quin és l''oceà més gran?', 'Pacífic', array['Atlàntic', 'Índic', 'Àrtic']::text[], true),
  (39, 'Quantes peces hi ha en total en un tauler d''escacs a l''inici?', '32', array['30', '36', '28']::text[], false),
  (40, 'Quants jugadors té un equip de rugbi XV al camp?', '15', array['13', '11', '12']::text[], true),
  (41, 'Quants Tours de França va guanyar Miguel Induráin?', '5', array['4', '6', '3']::text[], false),
  (42, 'Qui va pintar «La Gioconda»?', 'Leonardo da Vinci', array['Rafael', 'Miquel Àngel', 'Botticelli']::text[], true),
  (43, 'Quin és l''os més llarg del cos humà?', 'El fèmur', array['La tíbia', 'L''húmer', 'El peroné']::text[], false),
  (44, 'Qui va descobrir la penicil·lina?', 'Alexander Fleming', array['Louis Pasteur', 'Marie Curie', 'Robert Koch']::text[], true),
  (45, 'Qui va ser la primera persona a guanyar dos premis Nobel?', 'Marie Curie', array['Linus Pauling', 'Albert Einstein', 'Niels Bohr']::text[], false),
  (46, 'Quin d''aquests instruments és típic de la cobla de sardanes?', 'Tenora', array['Gralla', 'Dolçaina', 'Bandoneó']::text[], false),
  (47, 'Com es diu el nen o nena que corona un castell?', 'Enxaneta', array['Acotxador', 'Baix', 'Crossa']::text[], false),
  (48, 'Quin dia és Sant Jordi?', '23 d''abril', array['24 de juny', '11 de setembre', '23 de juny']::text[], true),
  (49, 'Qui va dirigir «Titanic» (1997)?', 'James Cameron', array['Steven Spielberg', 'Ridley Scott', 'Christopher Nolan']::text[], true),
  (50, 'Quin grup va treure l''àlbum «Abbey Road»?', 'The Beatles', array['The Rolling Stones', 'Queen', 'Pink Floyd']::text[], true),
  (51, 'Quants elements té la taula periòdica?', '118', array['108', '112', '124']::text[], false),
  (52, 'Quin és el mamífer més gran del món?', 'La balena blava', array['L''elefant africà', 'El catxalot', 'L''orca']::text[], false),
  (53, 'Qui va pintar «La persistència de la memòria» (els rellotges tous)?', 'Salvador Dalí', array['René Magritte', 'Joan Miró', 'Pablo Picasso']::text[], false),
  (54, 'Quina ciutat va acollir els Jocs Olímpics del 2024?', 'París', array['Los Angeles', 'Tòquio', 'Londres']::text[], true),
  (55, 'Quants jocs cal guanyar, com a mínim, per endur-se un set de tennis?', '6', array['5', '7', '4']::text[], true),
  (56, 'Quin país té més medalles olímpiques de la història?', 'Estats Units', array['Rússia', 'Xina', 'Alemanya']::text[], false),
  (57, 'Qui va crear Sherlock Holmes?', 'Arthur Conan Doyle', array['Agatha Christie', 'Edgar Allan Poe', 'Charles Dickens']::text[], true),
  (58, 'Qui va fundar Microsoft amb Paul Allen?', 'Bill Gates', array['Steve Jobs', 'Steve Wozniak', 'Larry Page']::text[], true),
  (59, 'Quantes cavitats (cambres) té el cor humà?', '4', array['2', '3', '6']::text[], true),
  (60, 'Quin pH té l''aigua pura a 25 °C?', '7', array['0', '14', '5']::text[], false),
  (61, 'Qui va escriure «Don Quijote de la Mancha»?', 'Miguel de Cervantes', array['Lope de Vega', 'Francisco de Quevedo', 'Calderón de la Barca']::text[], true),
  (62, 'Quin rei va morir a la batalla de Muret (1213)?', 'Pere el Catòlic', array['Jaume I', 'Alfons el Cast', 'Pere el Gran']::text[], false),
  (63, 'En quin any va caure Barcelona en la Guerra de Successió (11 de setembre)?', '1714', array['1713', '1701', '1640']::text[], true),
  (64, 'Quin president de la Generalitat va proclamar l''Estat Català el 6 d''octubre de 1934?', 'Lluís Companys', array['Francesc Macià', 'Josep Tarradellas', 'Josep Irla']::text[], false),
  (65, 'Quina és l''estrella més propera a la Terra?', 'El Sol', array['Pròxima Centauri', 'Sírius', 'Betelgeuse']::text[], true),
  (66, 'Quants satèl·lits naturals té Mart?', '2', array['0', '1', '4']::text[], false),
  (67, 'Qui va compondre «Les quatre estacions»?', 'Antonio Vivaldi', array['Johann Sebastian Bach', 'Georg Friedrich Händel', 'Wolfgang Amadeus Mozart']::text[], false),
  (68, 'Quin és l''únic mamífer capaç de volar (no planar)?', 'El ratpenat', array['L''esquirol volador', 'El colibrí', 'El petaure']::text[], false),
  (69, 'Quantes Copes del Món de futbol ha guanyat el Brasil?', '5', array['4', '6', '3']::text[], false),
  (70, 'En quin any va esclatar la Revolució Francesa?', '1789', array['1776', '1804', '1815']::text[], false),
  (71, 'Qui va pintar «Les senyoretes del carrer d''Avinyó»?', 'Pablo Picasso', array['Joan Miró', 'Ramon Casas', 'Santiago Rusiñol']::text[], false),
  (72, 'Qui va escriure «Així parlà Zaratustra»?', 'Friedrich Nietzsche', array['Arthur Schopenhauer', 'Immanuel Kant', 'G. W. F. Hegel']::text[], false),
  (73, 'Quina guerra va tancar el tractat de Versalles del 1919?', 'La Primera Guerra Mundial', array['La guerra francoprussiana', 'La guerra de Crimea', 'La guerra dels Balcans']::text[], false),
  (74, 'Quina institució va presidir Enric Prat de la Riba des del 1914?', 'La Mancomunitat', array['La Generalitat', 'El Parlament', 'L''Ateneu Barcelonès']::text[], false),
  (75, 'Qui va projectar el Palau de la Música Catalana?', 'Lluís Domènech i Montaner', array['Antoni Gaudí', 'Josep Puig i Cadafalch', 'Josep Maria Jujol']::text[], false),
  (76, 'Qui va projectar la Casa Amatller, al passeig de Gràcia?', 'Josep Puig i Cadafalch', array['Antoni Gaudí', 'Lluís Domènech i Montaner', 'Enric Sagnier']::text[], false),
  (77, 'En quin any va ser la Setmana Tràgica de Barcelona?', '1909', array['1902', '1917', '1923']::text[], false),
  (78, 'Quin imperi va governar Solimà el Magnífic?', 'L''otomà', array['El persa', 'El mogol', 'El bizantí']::text[], false),
  (79, 'En quin any va caure Constantinoble en mans dels otomans?', '1453', array['1204', '1492', '1517']::text[], false),
  (80, 'Qui va escriure «El príncep», el tractat de política del segle XVI?', 'Nicolau Maquiavel', array['Thomas Hobbes', 'Jean-Jacques Rousseau', 'Montesquieu']::text[], false),
  (81, 'Qui va escriure «Guerra i pau»?', 'Lev Tolstoi', array['Fiódor Dostoievski', 'Anton Txékhov', 'Nikolai Gógol']::text[], false),
  (82, 'Qui va escriure «La metamorfosi»?', 'Franz Kafka', array['Albert Camus', 'Thomas Mann', 'Hermann Hesse']::text[], false),
  (83, 'Qui va escriure «Solitud»?', 'Víctor Català', array['Mercè Rodoreda', 'Narcís Oller', 'Montserrat Roig']::text[], false),
  (84, 'Qui va escriure «Pedra de tartera»?', 'Maria Barbal', array['Carme Riera', 'Imma Monsó', 'Mercè Rodoreda']::text[], false),
  (85, 'Qui va escriure «Incerta glòria»?', 'Joan Sales', array['Pere Calders', 'Salvador Espriu', 'Josep Pla']::text[], false),
  (86, 'Qui va escriure «El quadern gris»?', 'Josep Pla', array['Salvador Espriu', 'Josep Maria de Sagarra', 'J. V. Foix']::text[], false),
  (87, 'Qui va pintar «La noia de la perla»?', 'Johannes Vermeer', array['Rembrandt', 'Jan van Eyck', 'Peter Paul Rubens']::text[], false),
  (88, 'Qui va pintar «El jardí de les delícies»?', 'El Bosch', array['Pieter Brueghel el Vell', 'Albrecht Dürer', 'Jan van Eyck']::text[], false),
  (89, 'Qui va esculpir «El pensador»?', 'Auguste Rodin', array['Gian Lorenzo Bernini', 'Constantin Brâncuși', 'Aristides Maillol']::text[], false),
  (90, 'Qui va compondre «La flauta màgica»?', 'Wolfgang Amadeus Mozart', array['Gioachino Rossini', 'Richard Wagner', 'Franz Schubert']::text[], false),
  (91, 'Qui va compondre l''òpera «Aida»?', 'Giuseppe Verdi', array['Giacomo Puccini', 'Gioachino Rossini', 'Georges Bizet']::text[], false),
  (92, 'Qui va compondre l''òpera «Carmen»?', 'Georges Bizet', array['Giuseppe Verdi', 'Charles Gounod', 'Manuel de Falla']::text[], false),
  (93, 'Quin músic va fer famós «El cant dels ocells» arreu del món?', 'Pau Casals', array['Jordi Savall', 'Gaspar Cassadó', 'Isaac Albéniz']::text[], false),
  (94, 'Qui era el déu grec del vi?', 'Dionís', array['Hermes', 'Hefest', 'Apol·lo']::text[], false),
  (95, 'Com es deia Atena a la mitologia romana?', 'Minerva', array['Juno', 'Diana', 'Vesta']::text[], false),
  (96, 'Quant va durar la guerra dels Cent Anys?', '116 anys', array['100 anys', '99 anys', '108 anys']::text[], false),
  (97, 'Qui va ser l''últim tsar de Rússia?', 'Nicolau II', array['Alexandre III', 'Alexandre II', 'Pau I']::text[], false),
  (98, 'Qui va ser el primer emperador romà?', 'August', array['Juli Cèsar', 'Neró', 'Tiberi']::text[], false),
  (99, 'Qui va ser la primera dona del món que va ser primera ministra (Ceilan, 1960)?', 'Sirimavo Bandaranaike', array['Indira Gandhi', 'Golda Meir', 'Benazir Bhutto']::text[], false),
  (100, 'Quina moneda tenia Portugal abans de l''euro?', 'L''escut', array['El real', 'La lira', 'La dracma']::text[], false),
  (101, 'Quina és la tercera lletra de l''alfabet grec?', 'Gamma', array['Delta', 'Beta', 'Èpsilon']::text[], false),
  (102, 'Quin any és MCMLXXXIV?', '1984', array['1974', '1986', '1964']::text[], false),
  (103, 'Què estudia la numismàtica?', 'Les monedes', array['Els segells', 'Els escuts', 'Els nombres']::text[], false),
  (104, 'Qui va fundar la Companyia de Jesús (els jesuïtes)?', 'Ignasi de Loiola', array['Francesc Xavier', 'Domènec de Guzmán', 'Ramon de Penyafort']::text[], false),
  (105, 'Qui era l''esposa de Ramon Berenguer IV, que va unir Catalunya i Aragó?', 'Peronella', array['Maria de Montpeller', 'Violant d''Hongria', 'Elionor de Castella']::text[], false),
  (106, 'A quina illa va morir Napoleó?', 'Santa Helena', array['Elba', 'Còrsega', 'Malta']::text[], false),
  (107, 'Quin país va ser el primer a aprovar el vot de les dones, el 1893?', 'Nova Zelanda', array['Finlàndia', 'Regne Unit', 'Estats Units']::text[], false),
  (108, 'Quin president dels Estats Units va dimitir pel cas Watergate?', 'Richard Nixon', array['Gerald Ford', 'Lyndon B. Johnson', 'Jimmy Carter']::text[], false),
  (109, 'En quin any van assassinar John F. Kennedy?', '1963', array['1961', '1965', '1968']::text[], false),
  (110, 'En quin any va ser la Revolució dels Clavells?', '1974', array['1968', '1976', '1978']::text[], false),
  (111, 'Quin rei va abolir les institucions catalanes amb el decret de Nova Planta?', 'Felip V', array['Felip IV', 'Carles III', 'Ferran VII']::text[], false),
  (112, 'Qui va escriure la lletra actual d''«Els Segadors»?', 'Emili Guanyavents', array['Jacint Verdaguer', 'Joan Maragall', 'Àngel Guimerà']::text[], false),
  (113, 'De quin color és la camisa dels Castellers de Vilafranca?', 'Verda', array['Vermella', 'Blava', 'Rosa']::text[], false),
  (114, 'A quina ciutat se celebra la Patum?', 'Berga', array['Solsona', 'Manresa', 'Vic']::text[], false)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, easy = excluded.easy;

insert into tv_cultura(id, q, a, w, easy) values
  (1, 'Quin grup canta «Bohemian Rhapsody»?', 'Queen', array['The Beatles', 'Pink Floyd', 'The Rolling Stones']::text[], true),
  (2, 'Qui va dirigir «Pulp Fiction»?', 'Quentin Tarantino', array['Martin Scorsese', 'Steven Spielberg', 'Guy Ritchie']::text[], true),
  (3, 'Quin grup canta «Boig per tu»?', 'Sau', array['Els Pets', 'Txarango', 'Manel']::text[], true),
  (4, 'Com es diu la cançó d''Adele per a James Bond que va guanyar l''Oscar?', 'Skyfall', array['Spectre', 'No Time to Die', 'Casino Royale']::text[], false),
  (5, 'Qui va escriure «El petit príncep»?', 'Antoine de Saint-Exupéry', array['Jules Verne', 'Victor Hugo', 'Albert Camus']::text[], true),
  (6, 'Qui canta «Thriller»?', 'Michael Jackson', array['Prince', 'Stevie Wonder', 'Lionel Richie']::text[], true),
  (7, 'Qui va dirigir «Titanic»?', 'James Cameron', array['Steven Spielberg', 'Ridley Scott', 'Christopher Nolan']::text[], true),
  (8, 'Quin grup canta «Smells Like Teen Spirit»?', 'Nirvana', array['Pearl Jam', 'Soundgarden', 'Foo Fighters']::text[], true),
  (9, 'De quina ciutat eren els Beatles?', 'Liverpool', array['Manchester', 'Londres', 'Birmingham']::text[], true),
  (10, 'Qui canta «Like a Prayer»?', 'Madonna', array['Cyndi Lauper', 'Whitney Houston', 'Kylie Minogue']::text[], true),
  (11, 'Quin actor fa de Jack Sparrow a «Pirates del Carib»?', 'Johnny Depp', array['Orlando Bloom', 'Brad Pitt', 'Javier Bardem']::text[], true),
  (12, 'Qui va escriure la saga de «Harry Potter»?', 'J. K. Rowling', array['J. R. R. Tolkien', 'Roald Dahl', 'C. S. Lewis']::text[], true),
  (13, 'Qui va escriure «Romeu i Julieta»?', 'William Shakespeare', array['Charles Dickens', 'Oscar Wilde', 'Christopher Marlowe']::text[], true),
  (14, 'Quin grup canta «Bon dia»?', 'Els Pets', array['Sopa de Cabra', 'Lax''n''Busto', 'Obrint Pas']::text[], false),
  (15, 'Quin grup canta «L''Empordà»?', 'Sopa de Cabra', array['Els Pets', 'Sau', 'Lax''n''Busto']::text[], false),
  (16, 'Qui va compondre «L''Estaca»?', 'Lluís Llach', array['Raimon', 'Joan Manuel Serrat', 'Pau Riba']::text[], false),
  (17, 'Qui canta «Al vent»?', 'Raimon', array['Lluís Llach', 'Joan Manuel Serrat', 'Maria del Mar Bonet']::text[], false),
  (18, 'De quin poble és Rosalía?', 'Sant Esteve Sesrovires', array['Sabadell', 'Terrassa', 'Martorell']::text[], false),
  (19, 'En quin disc de Rosalía hi ha «Malamente»?', 'El mal querer', array['Motomami', 'Los Ángeles', 'Lux']::text[], false),
  (20, 'Quin grup canta «Pa amb oli i sal»?', 'Blaumut', array['Manel', 'Txarango', 'Els Catarres']::text[], false),
  (21, 'Quin grup canta «Benvolgut»?', 'Manel', array['Els Amics de les Arts', 'Blaumut', 'Mishima']::text[], false),
  (22, 'Qui va dirigir «Pa negre»?', 'Agustí Villaronga', array['Isabel Coixet', 'Carla Simón', 'Bigas Luna']::text[], false),
  (23, 'Amb quina pel·lícula va guanyar Carla Simón l''Os d''Or de Berlín (2022)?', 'Alcarràs', array['Estiu 1993', 'Romería', 'Pa negre']::text[], false),
  (24, 'De quina pel·lícula és la frase «I''ll be back»?', 'Terminator', array['Rambo', 'Robocop', 'Predator']::text[], true),
  (25, 'De quina saga és la frase «Que la Força t''acompanyi»?', 'Star Wars', array['Star Trek', 'Dune', 'Matrix']::text[], true),
  (26, 'Quin estudi va fer «Toy Story»?', 'Pixar', array['DreamWorks', 'Illumination', 'Blue Sky']::text[], true),
  (27, 'Qui va dirigir «El Padrí»?', 'Francis Ford Coppola', array['Martin Scorsese', 'Brian De Palma', 'Sergio Leone']::text[], true),
  (28, 'Quina pel·lícula coreana va guanyar l''Oscar a la millor pel·lícula?', 'Paràsits', array['Old Boy', 'Burning', 'Train to Busan']::text[], false),
  (29, 'Amb quina pel·lícula va guanyar Leonardo DiCaprio el seu primer Oscar?', 'The Revenant', array['Titanic', 'El llop de Wall Street', 'Origen']::text[], false),
  (30, 'Quin grup canta «Hey Jude»?', 'The Beatles', array['The Rolling Stones', 'The Who', 'The Kinks']::text[], true),
  (31, 'Quin grup canta «Wonderwall»?', 'Oasis', array['Blur', 'Radiohead', 'Coldplay']::text[], true),
  (32, 'Qui canta «Shape of You»?', 'Ed Sheeran', array['Justin Bieber', 'Sam Smith', 'Harry Styles']::text[], true),
  (33, 'Qui canta «Shake It Off»?', 'Taylor Swift', array['Katy Perry', 'Lady Gaga', 'Ariana Grande']::text[], true),
  (34, 'On va néixer Freddie Mercury?', 'Zanzíbar', array['Índia', 'Londres', 'Egipte']::text[], false),
  (35, 'De quin país era Bob Marley?', 'Jamaica', array['Cuba', 'Trinitat i Tobago', 'Barbados']::text[], true),
  (36, 'Qui canta «Despacito» amb Daddy Yankee?', 'Luis Fonsi', array['Enrique Iglesias', 'J Balvin', 'Ricky Martin']::text[], true),
  (37, 'Qui canta «Macarena»?', 'Los del Río', array['Los Chunguitos', 'Camela', 'King África']::text[], true),
  (38, 'Quin actor fa de Màxim a «Gladiator» (2000)?', 'Russell Crowe', array['Mel Gibson', 'Brad Pitt', 'Gerard Butler']::text[], false),
  (39, 'Quin actor fa de Forrest Gump?', 'Tom Hanks', array['Kevin Costner', 'Robin Williams', 'Jim Carrey']::text[], true),
  (40, 'Qui va escriure «El Senyor dels Anells»?', 'J. R. R. Tolkien', array['C. S. Lewis', 'George R. R. Martin', 'J. K. Rowling']::text[], true),
  (41, 'Com es diu el pare de Simba a «El rei lleó»?', 'Mufasa', array['Scar', 'Rafiki', 'Zazu']::text[], true),
  (42, 'Qui va dirigir «Jurassic Park»?', 'Steven Spielberg', array['George Lucas', 'James Cameron', 'Robert Zemeckis']::text[], true),
  (43, 'Quin cotxe fa servir el Doc a «Retorn al futur»?', 'DeLorean', array['Ford Mustang', 'Cadillac', 'Chevrolet Camaro']::text[], false),
  (44, 'De quin país són els Daft Punk?', 'França', array['Alemanya', 'Bèlgica', 'Països Baixos']::text[], false),
  (45, 'De quin país és el grup ABBA?', 'Suècia', array['Noruega', 'Dinamarca', 'Finlàndia']::text[], true),
  (46, 'De quin país és el grup U2?', 'Irlanda', array['Escòcia', 'Anglaterra', 'Gal·les']::text[], true),
  (47, 'A qui anomenaven «el Rei del rock and roll»?', 'Elvis Presley', array['Chuck Berry', 'Little Richard', 'Jerry Lee Lewis']::text[], true),
  (48, 'Qui canta «Mediterráneo»?', 'Joan Manuel Serrat', array['Joaquín Sabina', 'Lluís Llach', 'Miguel Ríos']::text[], false),
  (49, 'De quina ciutat són els Estopa?', 'Cornellà de Llobregat', array['L''Hospitalet de Llobregat', 'Badalona', 'Sabadell']::text[], false),
  (50, 'Quina pel·lícula d''Almodóvar va guanyar l''Oscar a la millor pel·lícula estrangera (2000)?', 'Todo sobre mi madre', array['Volver', 'Hable con ella', 'Mujeres al borde de un ataque de nervios']::text[], false),
  (51, 'Amb quina pel·lícula va guanyar Javier Bardem l''Oscar?', 'No és país per a vells', array['Mar adentro', 'Biutiful', 'Skyfall']::text[], false),
  (52, 'Qui canta «Rolling in the Deep»?', 'Adele', array['Amy Winehouse', 'Duffy', 'Florence + The Machine']::text[], true),
  (53, 'Quina pel·lícula va guanyar l''Oscar a la millor pel·lícula el 2026?', 'One Battle After Another', array['Sinners', 'Hamnet', 'Frankenstein']::text[], false),
  (54, 'Qui va guanyar l''Oscar al millor actor el 2026?', 'Michael B. Jordan', array['Leonardo DiCaprio', 'Timothée Chalamet', 'Ethan Hawke']::text[], false),
  (55, 'Qui va guanyar l''Oscar a la millor direcció el 2026?', 'Paul Thomas Anderson', array['Ryan Coogler', 'Chloé Zhao', 'Joachim Trier']::text[], false),
  (56, 'Qui va guanyar el 2026 el primer Grammy a l''àlbum de l''any per a un disc en castellà?', 'Bad Bunny', array['Rosalía', 'Karol G', 'Shakira']::text[], false),
  (57, 'Quin grup va fer quatre concerts seguits a l''Estadi Olímpic l''octubre del 2026?', 'Oques Grasses', array['Els Catarres', 'The Tyets', 'Mishima']::text[], false),
  (58, 'Quin actor va plegar de «Polònia» el 2026, després de més de vint anys?', 'Queco Novell', array['Pep Plaza', 'Cesc Casanova', 'Ivan Labanda']::text[], false),
  (59, 'Quina va guanyar l''Oscar a la millor pel·lícula d''animació el 2026?', 'KPop Demon Hunters', array['Zootròpolis 2', 'Elio', 'Arco']::text[], false),
  (60, 'Qui va dirigir «Vertigen»?', 'Alfred Hitchcock', array['Orson Welles', 'Billy Wilder', 'Fritz Lang']::text[], false),
  (61, 'Qui va dirigir «2001: Una odissea de l''espai»?', 'Stanley Kubrick', array['Ridley Scott', 'Andrei Tarkovski', 'George Lucas']::text[], false),
  (62, 'Qui va dirigir «Blade Runner» (1982)?', 'Ridley Scott', array['James Cameron', 'Paul Verhoeven', 'John Carpenter']::text[], false),
  (63, 'Qui va dirigir «El viatge de Chihiro»?', 'Hayao Miyazaki', array['Isao Takahata', 'Mamoru Hosoda', 'Satoshi Kon']::text[], false),
  (64, 'Qui va dirigir «Anora»?', 'Sean Baker', array['Yorgos Lanthimos', 'Greta Gerwig', 'Ari Aster']::text[], false),
  (65, 'Qui va dirigir «Paràsits»?', 'Bong Joon-ho', array['Park Chan-wook', 'Lee Chang-dong', 'Kim Ki-duk']::text[], false),
  (66, 'Quin actor feia de Tony Soprano?', 'James Gandolfini', array['Steve Buscemi', 'Joe Pesci', 'Ray Liotta']::text[], false),
  (67, 'A quina ciutat passa «Breaking Bad»?', 'Albuquerque', array['Phoenix', 'El Paso', 'Tucson']::text[], false),
  (68, 'A quina ciutat passa «The Wire»?', 'Baltimore', array['Detroit', 'Chicago', 'Filadèlfia']::text[], false),
  (69, 'Quin grup va treure «OK Computer»?', 'Radiohead', array['Blur', 'Muse', 'The Verve']::text[], false),
  (70, 'Quin grup va treure «Rumours»?', 'Fleetwood Mac', array['Eagles', 'Bee Gees', 'Supertramp']::text[], false),
  (71, 'Quin grup va treure «The Dark Side of the Moon»?', 'Pink Floyd', array['Led Zeppelin', 'Genesis', 'Deep Purple']::text[], false),
  (72, 'Qui canta «Purple Rain»?', 'Prince', array['David Bowie', 'Stevie Wonder', 'George Michael']::text[], false),
  (73, 'Quin grup va treure «London Calling»?', 'The Clash', array['Sex Pistols', 'Ramones', 'The Jam']::text[], false),
  (74, 'Qui és el cantant de The Cure?', 'Robert Smith', array['Morrissey', 'Ian Curtis', 'Dave Gahan']::text[], false),
  (75, 'Quin grup canta «Blue Monday»?', 'New Order', array['Depeche Mode', 'The Cure', 'Pet Shop Boys']::text[], false),
  (76, 'Quin grup va treure el disc «Batiscafo Katiuscas»?', 'Antònia Font', array['Manel', 'Mishima', 'Els Pets']::text[], false),
  (77, 'Quin grup canta «Llença''t»?', 'Lax''n''Busto', array['Sopa de Cabra', 'Gossos', 'Els Pets']::text[], false),
  (78, 'Quin grup canta «Corren», amb Macaco?', 'Gossos', array['Lax''n''Busto', 'Sau', 'Txarango']::text[], false),
  (79, 'Quin grup canta «La flama»?', 'Obrint Pas', array['La Gossa Sorda', 'Txarango', 'Zoo']::text[], false),
  (80, 'Quin grup canta «Jean-Luc»?', 'Els Amics de les Arts', array['Manel', 'Antònia Font', 'Blaumut']::text[], false),
  (81, 'Quin grup canta «Coti x Coti»?', 'The Tyets', array['Figa Flawas', 'Stay Homas', '31 FAM']::text[], false),
  (82, 'Com es diu el disc que Rosalía va treure el 2025?', 'Lux', array['Motomami', 'El mal querer', 'Los Ángeles']::text[], false),
  (83, 'Qui va dirigir «Estiu 1993»?', 'Carla Simón', array['Neus Ballús', 'Isabel Coixet', 'Elena Martín']::text[], false),
  (84, 'Quin actor fa de conductor d''autobús a «El 47»?', 'Eduard Fernández', array['Sergi López', 'David Verdaguer', 'Francesc Orella']::text[], false),
  (85, 'Qui va dirigir «La societat de la neu»?', 'J. A. Bayona', array['Alejandro Amenábar', 'Rodrigo Sorogoyen', 'Cesc Gay']::text[], false),
  (86, 'Qui va dirigir «Mar adentro»?', 'Alejandro Amenábar', array['Fernando León de Aranoa', 'Julio Medem', 'Pedro Almodóvar']::text[], false),
  (87, 'Qui va dirigir la pel·lícula «Fargo»?', 'Els germans Coen', array['David Fincher', 'Quentin Tarantino', 'David Lynch']::text[], false),
  (88, 'Qui va crear «Twin Peaks» amb Mark Frost?', 'David Lynch', array['David Fincher', 'Tim Burton', 'Chris Carter']::text[], false),
  (89, 'Qui va escriure «Crim i càstig»?', 'Fiódor Dostoievski', array['Lev Tolstoi', 'Ivan Turguénev', 'Mikhaïl Bulgàkov']::text[], false),
  (90, 'Qui va escriure «El vigilant en el camp de sègol»?', 'J. D. Salinger', array['Jack Kerouac', 'John Steinbeck', 'Ernest Hemingway']::text[], false),
  (91, 'Qui va escriure «Un món feliç»?', 'Aldous Huxley', array['George Orwell', 'Ray Bradbury', 'Isaac Asimov']::text[], false),
  (92, 'Qui va escriure «Canto jo i la muntanya balla»?', 'Irene Solà', array['Eva Baltasar', 'Marta Orriols', 'Maria Barbal']::text[], false),
  (93, 'Qui va escriure «El nom de la rosa»?', 'Umberto Eco', array['Italo Calvino', 'Ken Follett', 'Primo Levi']::text[], false),
  (94, 'Qui era el bateria de Nirvana?', 'Dave Grohl', array['Krist Novoselic', 'Chad Smith', 'Lars Ulrich']::text[], false),
  (95, 'Qui és el guitarrista de Queen?', 'Brian May', array['Jimmy Page', 'David Gilmour', 'Keith Richards']::text[], false),
  (96, 'Qui va compondre la música d''«El bo, el lleig i el dolent»?', 'Ennio Morricone', array['Nino Rota', 'John Williams', 'Bernard Herrmann']::text[], false),
  (97, 'Qui va compondre la música d''«Interstellar»?', 'Hans Zimmer', array['John Williams', 'Howard Shore', 'Ludwig Göransson']::text[], false)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, easy = excluded.easy;

insert into tv_actualitat(id, q, a, w, fins) values
  (1, 'Qui és el primer ministre del Regne Unit?', 'Andy Burnham', array['Keir Starmer', 'Rishi Sunak', 'Wes Streeting']::text[], date '2027-12-31'),
  (2, 'Qui és el canceller d''Alemanya?', 'Friedrich Merz', array['Olaf Scholz', 'Robert Habeck', 'Markus Söder']::text[], date '2027-12-31'),
  (3, 'Qui és el primer ministre del Canadà?', 'Mark Carney', array['Justin Trudeau', 'Pierre Poilievre', 'Jagmeet Singh']::text[], date '2027-12-31'),
  (4, 'Qui està al capdavant del govern del Japó?', 'Sanae Takaichi', array['Shigeru Ishiba', 'Fumio Kishida', 'Shinjirō Koizumi']::text[], date '2027-12-31'),
  (5, 'Qui és el primer ministre d''Israel?', 'Gadi Eisenkot', array['Benjamin Netanyahu', 'Yair Lapid', 'Benny Gantz']::text[], date '2027-12-31'),
  (6, 'Qui és el primer ministre d''Hongria?', 'Péter Magyar', array['Viktor Orbán', 'Péter Szijjártó', 'Robert Fico']::text[], date '2027-12-31'),
  (7, 'Qui presideix Mèxic?', 'Claudia Sheinbaum', array['Andrés Manuel López Obrador', 'Xóchitl Gálvez', 'Marcelo Ebrard']::text[], date '2027-12-31'),
  (8, 'Qui està al capdavant del govern d''Itàlia?', 'Giorgia Meloni', array['Matteo Salvini', 'Elly Schlein', 'Mario Draghi']::text[], date '2027-12-31'),
  (9, 'Qui presideix el Brasil?', 'Lula da Silva', array['Jair Bolsonaro', 'Flávio Bolsonaro', 'Dilma Rousseff']::text[], date '2027-12-31'),
  (10, 'Qui és el president de Xile?', 'José Antonio Kast', array['Gabriel Boric', 'Jeannette Jara', 'Evelyn Matthei']::text[], date '2027-12-31'),
  (11, 'Qui és el president de Colòmbia?', 'Abelardo de la Espriella', array['Gustavo Petro', 'Iván Cepeda', 'Iván Duque']::text[], date '2027-12-31'),
  (12, 'Qui presideix el Perú?', 'Keiko Fujimori', array['Dina Boluarte', 'Pedro Castillo', 'Roberto Sánchez']::text[], date '2027-12-31'),
  (13, 'Qui és el primer ministre dels Països Baixos?', 'Rob Jetten', array['Mark Rutte', 'Geert Wilders', 'Dick Schoof']::text[], date '2027-12-31'),
  (14, 'Qui és el primer ministre de França?', 'Sébastien Lecornu', array['François Bayrou', 'Michel Barnier', 'Gabriel Attal']::text[], date '2027-04-15'),
  (15, 'Qui és el president de Polònia?', 'Karol Nawrocki', array['Andrzej Duda', 'Rafał Trzaskowski', 'Lech Wałęsa']::text[], date '2027-12-31'),
  (16, 'Qui és el president de Portugal?', 'António José Seguro', array['Marcelo Rebelo de Sousa', 'André Ventura', 'António Costa']::text[], date '2027-12-31'),
  (17, 'Qui és el primer ministre de Portugal?', 'Luís Montenegro', array['António Costa', 'André Ventura', 'Pedro Nuno Santos']::text[], date '2027-12-31'),
  (18, 'Qui és el primer ministre de Txèquia?', 'Andrej Babiš', array['Petr Fiala', 'Petr Pavel', 'Robert Fico']::text[], date '2027-12-31'),
  (19, 'Qui presideix Irlanda?', 'Catherine Connolly', array['Michael D. Higgins', 'Heather Humphreys', 'Micheál Martin']::text[], date '2027-12-31'),
  (20, 'Qui és el president de Corea del Sud?', 'Lee Jae-myung', array['Yoon Suk-yeol', 'Moon Jae-in', 'Han Duck-soo']::text[], date '2027-12-31'),
  (21, 'Qui és el president de Bolívia?', 'Rodrigo Paz', array['Luis Arce', 'Evo Morales', 'Jorge Quiroga']::text[], date '2027-12-31'),
  (22, 'Qui presideix Veneçuela des de la captura de Nicolás Maduro?', 'Delcy Rodríguez', array['María Corina Machado', 'Edmundo González', 'Diosdado Cabello']::text[], date '2027-04-30'),
  (23, 'Qui és el president de Síria?', 'Ahmed al-Sharaa', array['Baixar al-Assad', 'Mazloum Abdi', 'Riad Hijab']::text[], date '2027-12-31'),
  (24, 'Qui és el rei de Noruega?', 'Haakon VIII', array['Harald V', 'Olav V', 'Frederic X']::text[], date '2027-12-31'),
  (25, 'Qui és el rei de Dinamarca?', 'Frederic X', array['Cristià XI', 'Haakon VIII', 'Carles XVI Gustau']::text[], date '2027-12-31'),
  (26, 'Qui és el líder suprem de l''Iran?', 'Mojtaba Khamenei', array['Ali Khamenei', 'Masoud Pezeshkian', 'Hassan Rouhani']::text[], date '2027-12-31'),
  (27, 'Qui és el president de l''Argentina?', 'Javier Milei', array['Alberto Fernández', 'Sergio Massa', 'Mauricio Macri']::text[], date '2027-10-20'),
  (28, 'Qui és el president de l''Uruguai?', 'Yamandú Orsi', array['Luis Lacalle Pou', 'Álvaro Delgado', 'Tabaré Vázquez']::text[], date '2027-12-31'),
  (29, 'Qui és el cap de govern d''Andorra?', 'Xavier Espot', array['Antoni Martí', 'Jaume Bartumeu', 'Albert Pintat']::text[], date '2027-02-28'),
  (30, 'Qui presideix el Parlament de Catalunya?', 'Josep Rull', array['Anna Erra', 'Laura Borràs', 'Roger Torrent']::text[], date '2027-12-31'),
  (31, 'Qui presideix el Congrés dels Diputats?', 'Cayetana Álvarez de Toledo', array['Francina Armengol', 'Meritxell Batet', 'Cuca Gamarra']::text[], date '2027-12-31'),
  (32, 'Qui és l''alcalde de Barcelona?', 'Jaume Collboni', array['Xavier Trias', 'Ada Colau', 'Ernest Maragall']::text[], date '2027-05-15'),
  (33, 'Qui és el president de Romania?', 'Nicușor Dan', array['Klaus Iohannis', 'George Simion', 'Călin Georgescu']::text[], date '2027-12-31'),
  (34, 'Qui és el primer ministre d''Austràlia?', 'Anthony Albanese', array['Scott Morrison', 'Peter Dutton', 'Malcolm Turnbull']::text[], date '2027-12-31'),
  (35, 'Qui és el president d''Indonèsia?', 'Prabowo Subianto', array['Joko Widodo', 'Ferdinand Marcos Jr.', 'Anwar Ibrahim']::text[], date '2027-12-31'),
  (36, 'Qui és el primer ministre de Grècia?', 'Kyriakos Mitsotakis', array['Alexis Tsipras', 'Iannis Varufakis', 'Andonis Samaràs']::text[], date '2027-04-30'),
  (37, 'Qui és el president de Finlàndia?', 'Alexander Stubb', array['Sauli Niinistö', 'Petteri Orpo', 'Sanna Marin']::text[], date '2027-12-31'),
  (38, 'Qui és el secretari general de l''OTAN?', 'Mark Rutte', array['Jens Stoltenberg', 'Ben Wallace', 'Kaja Kallas']::text[], date '2027-12-31'),
  (39, 'Qui presideix el Consell Europeu?', 'António Costa', array['Charles Michel', 'Ursula von der Leyen', 'Roberta Metsola']::text[], date '2027-05-15'),
  (40, 'Qui és el gran duc de Luxemburg?', 'Guillem V', array['Enric', 'Joan', 'Lluís']::text[], date '2027-12-31'),
  (101, 'Com es deia el papa Lleó XIV abans de ser papa?', 'Robert Prevost', array['Pietro Parolin', 'Matteo Zuppi', 'Luis Antonio Tagle']::text[], null::date),
  (102, 'Qui va ser secretari general de l''ONU fins al desembre del 2026?', 'António Guterres', array['Ban Ki-moon', 'Kofi Annan', 'Rafael Grossi']::text[], null::date),
  (103, 'Quin país va adoptar l''euro l''1 de gener del 2026?', 'Bulgària', array['Romania', 'Croàcia', 'Polònia']::text[], null::date),
  (104, 'Qui va guanyar el Nobel de la Pau del 2026?', 'Navi Pillay', array['María Corina Machado', 'Greta Thunberg', 'Volodímir Zelenski']::text[], null::date),
  (105, 'Qui va guanyar el Nobel de Literatura del 2026?', 'Anne Carson', array['Margaret Atwood', 'László Krasznahorkai', 'Haruki Murakami']::text[], null::date),
  (106, 'Quin partit va ser primera força a Catalunya a les generals del 29 de novembre del 2026?', 'PSC', array['ERC', 'Junts', 'PP']::text[], null::date),
  (107, 'En quin parc va parlar Carles Puigdemont el dia que va tornar a Catalunya, el desembre del 2026?', 'Parc de la Ciutadella', array['Parc del Fòrum', 'Parc de Montjuïc', 'Parc de Joan Miró']::text[], null::date),
  (108, 'Quants anys va passar Carles Puigdemont a l''exili?', '9', array['7', '8', '11']::text[], null::date),
  (109, 'Quant fa d''alçada la torre de Jesús de la Sagrada Família?', '172,5 m', array['162,5 m', '182,5 m', '152,5 m']::text[], null::date),
  (110, 'Quin país va guanyar Eurovisió 2026?', 'Bulgària', array['Finlàndia', 'Israel', 'Suècia']::text[], null::date),
  (111, 'Quina missió va fer volar astronautes al voltant de la Lluna l''abril del 2026?', 'Artemis II', array['Artemis I', 'Gateway I', 'Apollo 18']::text[], null::date),
  (112, 'Qui va ser la primera persona del món amb una fortuna d''un bilió de dòlars?', 'Elon Musk', array['Jeff Bezos', 'Larry Ellison', 'Jensen Huang']::text[], null::date),
  (113, 'Quina empresa d''Elon Musk va sortir a borsa el juny del 2026?', 'SpaceX', array['Neuralink', 'The Boring Company', 'xAI']::text[], null::date),
  (114, 'Quin pas marítim va bloquejar l''Iran el 2026?', 'Estret d''Ormuz', array['Canal de Suez', 'Bab al-Mandeb', 'Estret del Bòsfor']::text[], null::date),
  (115, 'Quin país va deixar l''OPEP el maig del 2026?', 'Emirats Àrabs Units', array['Kuwait', 'Aràbia Saudita', 'Iraq']::text[], null::date),
  (116, 'Què va passar a les eleccions de mig mandat dels Estats Units del 2026?', 'Els demòcrates van guanyar les dues cambres', array['Els republicans van guanyar les dues cambres', 'Els demòcrates només van guanyar el Senat', 'Els republicans només van guanyar el Senat']::text[], null::date),
  (117, 'Quin mes del 2026 va sortir a la venda «GTA VI»?', 'Novembre', array['Maig', 'Setembre', 'Desembre']::text[], null::date),
  (118, 'Quina ciutat va acollir els Jocs d''hivern del 2026 amb Cortina d''Ampezzo?', 'Milà', array['Torí', 'Innsbruck', 'Bolzano']::text[], null::date),
  (119, 'Quin dia va ser l''eclipsi total de Sol del 2026?', '12 d''agost', array['2 d''agost', '21 d''agost', '12 de juliol']::text[], null::date),
  (120, 'A quina línia de Rodalies va ser l''accident de Gelida del gener del 2026?', 'R4', array['R1', 'R2', 'R3']::text[], null::date),
  (121, 'Quin problema va centrar la vaga general de l''11 de novembre del 2026 a Catalunya?', 'L''habitatge', array['Les pensions', 'La sanitat', 'L''educació']::text[], null::date),
  (122, 'Quina va ser la paraula de l''any 2026 del diccionari d''Oxford?', 'Slopaganda', array['Rage bait', 'Brain rot', 'Maxxing']::text[], null::date),
  (123, 'Quina malaltia dels animals va fer tancar Collserola el març del 2026?', 'Pesta porcina africana', array['Grip aviària', 'Llengua blava', 'Dermatosi nodular']::text[], null::date),
  (124, 'Contra qui va guanyar Lula les eleccions brasileres del 2026?', 'Flávio Bolsonaro', array['Jair Bolsonaro', 'Tarcísio de Freitas', 'Fernando Haddad']::text[], null::date),
  (125, 'Quants anys seguits havia governat Viktor Orbán quan va perdre, l''abril del 2026?', '16', array['8', '12', '20']::text[], null::date),
  (126, 'Quina proposta van rebutjar els islandesos en referèndum l''agost del 2026?', 'Reprendre les negociacions amb la UE', array['Sortir de l''OTAN', 'Abolir la caça de balenes', 'Adoptar la corona danesa']::text[], null::date),
  (127, 'Quin expresident de la Generalitat va morir el desembre del 2026?', 'Pasqual Maragall', array['Jordi Pujol', 'José Montilla', 'Artur Mas']::text[], null::date),
  (128, 'Amb quin país va signar la UE un acord de lliure comerç el desembre del 2026?', 'Índia', array['Indonèsia', 'Austràlia', 'Tailàndia']::text[], null::date),
  (129, 'Quin telescopi espacial va llançar la NASA l''agost del 2026?', 'Nancy Grace Roman', array['James Webb', 'Euclid', 'Vera C. Rubin']::text[], null::date),
  (130, 'Quina sonda va arribar el 2026 a un dia llum de la Terra?', 'Voyager 1', array['Voyager 2', 'New Horizons', 'Pioneer 10']::text[], null::date),
  (131, 'Quin altre microestat va signar l''acord d''associació amb la UE alhora que Andorra?', 'San Marino', array['Mònaco', 'Liechtenstein', 'El Vaticà']::text[], null::date),
  (132, 'Quin país va acollir la COP31, el 2026?', 'Turquia', array['Austràlia', 'Brasil', 'Egipte']::text[], null::date),
  (133, 'Quin càrrec ocupa una dona per primer cop des del gener del 2026?', 'Arquebisbe de Canterbury', array['Secretària general de l''ONU', 'Presidenta del BCE', 'Presidenta d''Islàndia']::text[], null::date),
  (134, 'Quants diputats calen per tenir majoria absoluta al Congrés espanyol?', '176', array['175', '180', '186']::text[], null::date),
  (135, 'Qui va dimitir com a primer ministre britànic el juny del 2026?', 'Keir Starmer', array['Rishi Sunak', 'Boris Johnson', 'Liz Truss']::text[], null::date),
  (136, 'Quina eina va anunciar OpenAI que tancava el març del 2026?', 'Sora', array['Codex', 'Whisper', 'ChatGPT']::text[], null::date),
  (137, 'Quants anys feia de la mort de Gaudí el 2026?', '100', array['75', '125', '150']::text[], null::date),
  (138, 'Quin dictador derrocat va ser condemnat a mort en absència l''agost del 2026?', 'Baixar al-Assad', array['Omar al-Baixir', 'Ben Ali', 'Iahya Jammeh']::text[], null::date)
on conflict (id) do update set q = excluded.q, a = excluded.a, w = excluded.w, fins = excluded.fins;

create or replace function tv_super_for(p_day date) returns text
language sql immutable as $fn$
  select case p_day when date '2026-12-20' then 'banderes+paperera'
                    when date '2026-12-25' then 'milionari+mida' -- SuperNadal
                    when date '2027-01-03' then 'signe+noms' end
$fn$;

create or replace function tv_ensure_day(p_day date) returns void
language plpgsql security definer set search_path = public, extensions as $fn$
declare
  v_kind text := tv_kind_for(p_day); v_game text;
  b record; p tv_places; v_opts text[]; v_t int; a int; c int; k int; v_q text; v_ans int; v_frac float8; v_label text; v_from text;
  v_flight float8; v_x0 int; v_land int; v_y0 int; v_vy int; v_g float8; v_params jsonb; i int; cat text; v_th text[]; v_cnt int[]; v_bag text[]; v_sums jsonb;
begin
  if exists(select 1 from tv_days where day = p_day) then return; end if;
  perform pg_advisory_xact_lock(hashtext('tv_ensure_day'));
  if exists(select 1 from tv_days where day = p_day) then return; end if;
  insert into tv_days(day, kind) values (p_day, v_kind);

  if tv_super_for(p_day) = 'milionari+mida' then
    -- 0 «Qui vol ser milionari?» (15 questions, played through tv_milio) · 1–12 «La mida importa» (same list and order as MIDA_QS in mida.ts)
    insert into tv_items(day, idx, data, secret) values (p_day, 0, jsonb_build_object('game', 'milio', 'params', '{}'::jsonb), jsonb_build_object('qs', tv_milio_build(p_day)));
    insert into tv_items(day, idx, data)
      select p_day, x.k, jsonb_build_object('game', 'mida', 'params', jsonb_build_object('id', x.id, 'cm', x.cm, 'tol', x.tol)) from (values
        -- >>> mida
        (1, 'pere3', 181::float8, 0.2::float8),
        (2, 'karbon', 2::float8, 0.2::float8),
        (3, 'fletxa', 5::float8, 0.2::float8),
        (4, 'aniol', 35::float8, 0.2::float8),
        (5, 'djnovita', 174::float8, 0.2::float8),
        (6, 'monki', 193::float8, 0.2::float8),
        (7, 'hanamichi', 290::float8, 0.2::float8),
        (8, 'escarpa', 193::float8, 0.2::float8),
        (9, 'markina', 196::float8, 0.2::float8),
        (10, 'granate', 1102.5::float8, 0.2::float8),
        (11, 'roc', 290::float8, 0.2::float8),
        (12, 'willy', 15000::float8, 0.35::float8)
        -- <<< mida
      ) x(k, id, cm, tol);
  elsif tv_super_for(p_day) = 'signe+noms' then
    -- 0 «El signe perdut»: 20 operations a ▢ b = r (same ranges as genSums in signe.ts): 4 of each sign + 4 at random, never 3 in a row,
    -- each with just one sign that fits, none repeated. The sign isn't sent. limit_s = time of a lost game (600 s), for the table.
    loop
      v_bag := array(select o from (select o from unnest(array['+', '-', 'x', '/']) o, generate_series(1, 4)
        union all select (array['+', '-', 'x', '/'])[tv_rand(1, 4)] from generate_series(1, 4)) y order by random());
      exit when not exists(select 1 from generate_series(3, 20) j where v_bag[j] = v_bag[j - 1] and v_bag[j] = v_bag[j - 2]);
    end loop;
    v_sums := '[]'::jsonb;
    for i in 1..20 loop
      loop
        if v_bag[i] = '+' then a := case when random() < 0.3 then tv_rand(10, 19) else tv_rand(1, 9) end; c := tv_rand(1, 9); k := a + c;
        elsif v_bag[i] = '-' then a := case when random() < 0.5 then tv_rand(10, 19) else tv_rand(2, 9) end; c := tv_rand(1, least(9, a)); k := a - c;
        elsif v_bag[i] = 'x' then a := tv_rand(2, 9); c := tv_rand(2, 9); k := a * c;
        else c := tv_rand(2, 9); k := tv_rand(1, 9); a := c * k; end if;
        exit when (a + c = k)::int + (a - c = k)::int + (a * c = k)::int + (a = k * c)::int = 1
          and not v_sums @> jsonb_build_array(jsonb_build_object('a', a, 'b', c, 'r', k));
      end loop;
      v_sums := v_sums || jsonb_build_object('a', a, 'b', c, 'r', k);
    end loop;
    insert into tv_items(day, idx, data) values (p_day, 0, jsonb_build_object('game', 'signe', 'limit_s', 600, 'params', jsonb_build_object('sums', v_sums)));
    -- 1–3 «Els noms al ritme»: the three levels; the app builds each round from its seed (NOMS_SEEDS in logic.ts)
    for i in 0..2 loop
      insert into tv_items(day, idx, data) values (p_day, i + 1, jsonb_build_object('game', 'noms', 'params', jsonb_build_object('level', i, 'seed', 270103 + i)));
    end loop;
  elsif v_kind = 'super' then
    -- 0–9 «Banderes»: 4–6 fakes + real ones, least recently used, shuffled; 10 «La paperera» (client-side game).
    -- (The two warm-up flags are not in tv_flags.)
    v_frac := random(); k := case when v_frac < 0.5 then 5 when v_frac < 0.75 then 4 else 6 end; i := 0; -- almost half and half
    for b in
      select * from (
        (select f.id, f.real, f.label from tv_flags f left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'flag:' || f.id
          where not f.real order by u.last nulls first, random() limit k)
        union all
        (select f.id, f.real, f.label from tv_flags f left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'flag:' || f.id
          where f.real and not f.easy order by u.last nulls first, random() limit 10 - k)
      ) x order by random()
    loop
      insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, i,
        jsonb_build_object('cat', 'banderes', 'input', 'choice', 'q', 'Aquesta bandera existeix?', 'options', jsonb_build_array('Existeix', 'És inventada'),
          'img', b.id, 'limit_s', 8),
        jsonb_build_object('answer', case when b.real then 0 else 1 end, 'label', b.label), 'flag:' || b.id);
      i := i + 1;
    end loop;
    insert into tv_items(day, idx, data) values (p_day, 10, jsonb_build_object('game', 'paperera', 'params', jsonb_build_object('seed', tv_rand(1, 2147483646))));
  elsif v_kind = 'coneixement' then
    -- 0 lèxic, 3 cultura general (+ from 2026-12-17: 4 esports, 5 música i cinema): multiple choice, least recently used question
    foreach cat in array case when p_day >= date '2026-12-17' then array['lexic', 'general', 'esports', 'cultura'] else array['lexic', 'general'] end
      -- 1 ciències (from 2026-12-31, SCI_FROM in logic.ts; before that, maths): one day in four it is a sum, see below
      || case when p_day >= date '2026-12-31' and random() >= 0.25 then array['ciencia'] else array[]::text[] end
      -- 2 actualitat (from 2027-01-04, ACT_FROM in logic.ts; before that, geografia)
      || case when p_day >= date '2027-01-04' then array['actualitat'] else array[]::text[] end loop
      execute format(
        'select x.id, x.q, x.a, x.w from %I x
           left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = %L || '':'' || x.id
           %s order by u.last nulls first, random() limit 1', 'tv_' || cat, cat,
        case when cat in ('general', 'cultura') then 'where not x.easy' when cat = 'actualitat' then format('where x.fins is null or x.fins >= %L', p_day) else '' end) into b;
      v_opts := array(select o from unnest(array[b.a] || b.w) o order by random());
      insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, case cat when 'lexic' then 0 when 'ciencia' then 1 when 'actualitat' then 2 when 'general' then 3 when 'esports' then 4 else 5 end,
        jsonb_build_object('cat', cat, 'input', 'choice', 'q', b.q, 'options', to_jsonb(v_opts), 'limit_s', 10),
        jsonb_build_object('answer', array_position(v_opts, b.a) - 1), cat || ':' || b.id);
    end loop;

    -- 1 mates (or ciències, the days without a multiple-choice question)
    -- mental-arithmetic level, 12 s (too short for a calculator)
    v_t := tv_rand(0, 4);
    if v_t = 0 then a := tv_rand(3, 9); c := tv_rand(6, 19); v_q := a || ' × ' || c; v_ans := a * c;
    elsif v_t = 1 then a := (array[10, 20, 25, 50, 75])[tv_rand(1, 5)]; c := 20 * tv_rand(2, 20); v_q := a || '% de ' || c; v_ans := c * a / 100;
    elsif v_t = 2 then a := tv_rand(11, 15); v_q := a || '²'; v_ans := a * a;
    elsif v_t = 3 then a := tv_rand(20, 99); c := tv_rand(11, 59); k := tv_rand(10, a + c - 1); v_q := a || ' + ' || c || ' − ' || k; v_ans := a + c - k;
    else c := tv_rand(3, 9); k := tv_rand(6, 15); v_q := (c * k) || ' ÷ ' || c; v_ans := k;
    end if;
    if not exists(select 1 from tv_items where day = p_day and idx = 1) then insert into tv_items(day, idx, data, secret) values (p_day, 1,
      jsonb_build_object('cat', case when p_day >= date '2026-12-31' then 'ciencia' else 'mates' end, 'input', 'number', 'q', 'Quant fa ' || v_q || '?', 'limit_s', 10),
      jsonb_build_object('answer', v_ans, 'num', true)); end if;

    -- 2 geografia (until 2027-01-03): least recently used country
    if p_day < date '2027-01-04' then
    select x.* into p from tv_places x
      left join (select bank_ref, max(day) last from tv_items group by bank_ref) u on u.bank_ref = 'geo:' || x.iso
      order by u.last nulls first, random() limit 1;
    v_t := case when tv_norm(p.capital) = tv_norm(p.country) then 1 else tv_rand(0, 2) end;
    insert into tv_items(day, idx, data, secret, bank_ref) values (p_day, 2,
      case v_t
        when 0 then jsonb_build_object('cat', 'geo', 'input', 'capital', 'q', 'Quina és la capital ' || coalesce(p.de, 'de ' || p.country) || '?', 'limit_s', 10)
        when 1 then jsonb_build_object('cat', 'geo', 'input', 'country', 'q', 'De quin país és aquesta bandera?', 'flag', lower(p.iso), 'limit_s', 10)
        else jsonb_build_object('cat', 'geo', 'input', 'country', 'q', 'De quin país és capital ' || p.capital || '?', 'limit_s', 10) end,
      case when v_t = 0 then jsonb_build_object('accept', to_jsonb(p.capital_acc), 'show', p.capital)
        else jsonb_build_object('accept', to_jsonb(p.country_acc), 'show', p.country) end,
      'geo:' || p.iso);
    end if;
  else
    -- Sentits: one round of each game, always in this order
    for i in 0..5 loop
      v_game := (array['ovelles', 'tempo', 'angle', 'split', 'track', 'esquiva'])[i + 1];
      if v_game = 'esquiva' then v_params := jsonb_build_object('seed', tv_rand(1, 2147483646));
      elsif v_game = 'ovelles' then
        -- from 2026-12-15 (same as genOvelles in logic.ts): 40 % one kind of drawing, 40 % two, 20 % three; the 1st is
        -- counted, the rest are decoys. All counts different, total <= 120.
        v_frac := random(); k := case when v_frac < 0.4 then 1 when v_frac < 0.8 then 2 else 3 end;
        v_th := array(select t from unnest(array['polles', 'pits', 'conys']) t order by random());
        loop
          v_cnt := array(select case k when 1 then tv_rand(40, 120) when 2 then tv_rand(20, 60) else tv_rand(15, 40) end from generate_series(1, k));
          exit when (select count(distinct x) from unnest(v_cnt) x) = k;
        end loop;
        v_params := jsonb_build_object('n', v_cnt[1], 'seed', tv_rand(1, 2147483646), 'theme', v_th[1]);
        if k > 1 then
          v_params := v_params || jsonb_build_object('others', (select jsonb_object_agg(v_th[j], v_cnt[j]) from generate_series(2, k) j));
        end if;
      elsif v_game = 'tempo' then v_params := jsonb_build_object('bpm', tv_rand(80, 130));
      elsif v_game = 'angle' then
        -- half of the rounds need more than one full turn (370°–1040°)
        if random() < 0.5 then
          loop v_t := tv_rand(370, 1040); exit when v_t % 90 between 4 and 86; end loop;
        else
          loop v_t := tv_rand(5, 355); exit when v_t % 90 between 4 and 86; end loop;
        end if;
        v_params := jsonb_build_object('target', v_t);
      elsif v_game = 'split' then
        v_from := case when random() < 0.5 then 'left' else 'right' end;
        -- always a fraction (never a percentage)
        loop c := (array[3, 5, 6, 7, 8, 9, 11, 12])[tv_rand(1, 8)]; a := tv_rand(1, c - 1); exit when gcd(a, c) = 1; end loop;
        v_frac := a::float8 / c; v_label := a || '/' || c;
        v_params := jsonb_build_object('label', v_label, 'from', v_from, 'target', case when v_from = 'left' then v_frac else 1 - v_frac end);
      else -- track
        loop
          -- half of the rounds bounce off the right wall (x = 800): unfolded landing 850–1450, mirrored
          v_flight := 1.5 + random() * 0.8; v_x0 := tv_rand(30, 140); v_y0 := tv_rand(40, 220); v_vy := tv_rand(200, 420);
          v_land := case when random() < 0.5 then tv_rand(850, 1450) else tv_rand(300, 770) end;
          v_g := 2 * (v_y0 + v_vy * v_flight) / (v_flight * v_flight);
          exit when v_y0 + v_vy * v_vy / (2 * v_g) <= 470;
        end loop;
        v_params := jsonb_build_object('x0', v_x0, 'y0', v_y0, 'vx', (v_land - v_x0) / v_flight, 'vy', v_vy, 'g', v_g, 'T', v_flight,
          'hide', v_flight * (0.5 + random() * 0.15), 'land', case when v_land > 800 then 1600 - v_land else v_land end);
      end if;
      insert into tv_items(day, idx, data) values (p_day, i, jsonb_build_object('game', v_game, 'params', v_params));
    end loop;
  end if;
end $fn$;

create or replace function tv_answer(p_idx int, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $fn$
declare
  v_day date := eq_today_date(); v_me uuid := current_member(); it tv_items; pl tv_plays; d tv_days;
  v_ms int; v_limit int; v_timeout boolean := false; v_correct boolean; v_score float8; v_err float8; v_txt text;
  pr jsonb; v_exp text; v_a float8; v_I float8; v_mean float8; v_sd float8; v_game text;
begin
  if v_me is null or not is_member() then raise exception 'no_membre'; end if;
  select * into d from tv_days where day = v_day;
  select * into it from tv_items where day = v_day and idx = p_idx;
  select * into pl from tv_plays where day = v_day and idx = p_idx and member_id = v_me for update;
  if not found then raise exception 'ronda_no_comencada'; end if;
  if pl.answered_at is not null then raise exception 'ronda_jugada'; end if;
  if it.data->>'game' = 'milio' then raise exception 'ronda_invalida'; end if; -- only tv_milio can close it
  v_ms := round(extract(epoch from clock_timestamp() - pl.started_at) * 1000)::int;

  if it.data ? 'input' then -- a question (Seny, or Superdiumenge flags)
    v_limit := (it.data->>'limit_s')::int * 1000;
    v_timeout := v_ms > v_limit + 2500;
    v_txt := p_answer #>> '{}';
    if v_timeout or v_txt is null then v_correct := false; v_ms := v_limit; -- "No ho sé" / no answer counts the full time
    elsif it.data->>'input' = 'choice' then v_correct := v_txt ~ '^[0-9]+$' and v_txt::int = (it.secret->>'answer')::int;
    elsif it.data->>'input' = 'number' then
      v_txt := replace(replace(btrim(v_txt), '.', ''), ',', '.');
      v_correct := v_txt ~ '^-?[0-9]+(\.[0-9]+)?$' and v_txt::numeric = (it.secret->>'answer')::numeric;
    else v_correct := tv_norm(v_txt) in (select jsonb_array_elements_text(it.secret->'accept'));
    end if;
    v_score := case when v_correct then 1 else 0 end;
    v_ms := least(v_ms, v_limit);
    v_exp := tv_expected(it.data, it.secret);
  else
    pr := it.data->'params'; v_game := it.data->>'game';
    if p_answer is null or jsonb_typeof(p_answer) = 'null' then
      v_score := 0; v_exp := 'Sense resposta';
      if v_game = 'paperera' then v_ms := 20; elsif v_game = 'signe' then v_ms := 600000; end if;
    elsif v_game = 'paperera' then -- answer: one {in, v, n} per throw (client-side game, n = attempts used, 2 max); 1 point per basket;
      -- ms holds the attempts: 2 per throw minus 1 per first-attempt basket (10–20)
      v_score := (select count(*) from jsonb_array_elements(case when jsonb_typeof(p_answer) = 'array' then p_answer else '[]'::jsonb end)
                  with ordinality x(e, k) where x.k <= 10 and jsonb_typeof(x.e) = 'object' and x.e->>'in' = 'true');
      v_ms := 20 - (select count(*) from jsonb_array_elements(case when jsonb_typeof(p_answer) = 'array' then p_answer else '[]'::jsonb end)
                  with ordinality x(e, k) where x.k <= 10 and jsonb_typeof(x.e) = 'object' and x.e->>'in' = 'true' and coalesce(x.e->>'n', '1') = '1');
      v_exp := v_score::int || ' de 10 a la paperera · ' || v_ms || ' intents';
    elsif v_game = 'signe' then -- answer = {ms, given: 20 signs}; same as signeResult() in logic.ts: ms = time + 2 s per mistake, score = hits
      v_mean := (p_answer->>'ms')::float8;
      if v_mean is null or not (v_mean > 0) then v_score := 0; v_ms := 600000; v_exp := 'Sense resposta';
      else
        select count(*) into v_score from jsonb_array_elements(pr->'sums') with ordinality x(e, k)
          where case p_answer->'given'->>(x.k::int - 1) when '+' then (e->>'a')::int + (e->>'b')::int = (e->>'r')::int when '−' then (e->>'a')::int - (e->>'b')::int = (e->>'r')::int
            when '×' then (e->>'a')::int * (e->>'b')::int = (e->>'r')::int when '÷' then (e->>'a')::int = (e->>'r')::int * (e->>'b')::int else false end;
        v_ms := least(600000, round(least(v_mean, v_ms))::int + 2000 * (20 - v_score::int)); -- never more than what the server has seen
        v_exp := replace(round(v_ms / 1000.0, 1)::text, '.', ',') || ' s (' || (20 - v_score::int) || case when v_score = 19 then ' error)' else ' errors)' end;
      end if;
    elsif v_game = 'noms' then -- answer = {good, of, claims}, judged by the phone; same as nomsScore() in logic.ts
      v_limit := (array[40, 48, 56])[(pr->>'level')::int + 1];
      v_a := greatest(0, least(v_limit, round(coalesce((p_answer->>'good')::float8, 0))));
      v_score := floor(100 * v_a / v_limit); v_exp := v_a::int || ' de ' || v_limit || ' noms';
    elsif v_game = 'mida' then -- answer = size given to the object, in cm. Same as scoreMida() in mida.ts: whole-% precision, error on |ln(answer / real)|
      v_a := (p_answer #>> '{}')::float8;
      if v_ms > 22500 then v_score := 0; v_exp := 'Temps esgotat (20 s)';
      elsif v_a is null or not (v_a > 0 and v_a < 1e300) then v_score := 0; v_exp := 'Sense resposta';
      else
        v_err := v_a / (pr->>'cm')::float8;
        v_score := case when floor((v_err - 1) * 100 + 0.5) = 0 then 100 else tv_gauss(abs(ln(v_err)), (pr->>'tol')::float8) end;
        v_exp := (floor((least(v_err, 1e6) - 1) * 100 + 0.5))::int || ' %';
      end if;
    elsif v_game = 'ovelles' then
      v_a := greatest(0, round(coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := abs(v_a - (pr->>'n')::float8) / (pr->>'n')::float8; v_score := tv_gauss(v_err, 0.2);
      v_exp := 'Hi havia ' || (pr->>'n') || ' ' || case coalesce(pr->>'theme', 'polles') when 'pits' then 'parells de pits' when 'conys' then 'conys' else 'polles' end
        || ' · has dit ' || v_a::int;
    elsif v_game = 'angle' then
      -- > 360°: full accumulated angle (extra/missing turns count, tolerance 14°); otherwise circular difference (8°)
      v_a := greatest(0, round(coalesce((p_answer #>> '{}')::float8, 0))); -- whole degrees, as shown
      if (pr->>'target')::float8 > 360 then
        v_err := abs(v_a - (pr->>'target')::float8); v_score := tv_gauss(v_err, 14);
      else
        v_err := mod(abs(mod(v_a::numeric, 360) - (pr->>'target')::numeric), 360); v_err := least(v_err, 360 - v_err); v_score := tv_gauss(v_err, 8);
      end if;
      v_exp := 'Objectiu ' || (pr->>'target') || '° · has fet ' || round(v_a::numeric) || '°';
    elsif v_game = 'split' then
      v_a := least(1.2, greatest(-0.2, coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := round(abs(v_a - (pr->>'target')::float8)::numeric, 3); v_score := tv_gauss(v_err, 0.05); -- to 0.1 %, as shown
      v_exp := 'Objectiu ' || (pr->>'label') || case when pr->>'label' like '%\%%' then '' else
        ' = ' || round((case when pr->>'from' = 'left' then (pr->>'target')::numeric else 1 - (pr->>'target')::numeric end) * 100, 1) || '%' end
        || ' · has marcat ' || round((case when pr->>'from' = 'left' then v_a::numeric else 1 - v_a::numeric end) * 100, 1) || '%';
    elsif v_game = 'esquiva' then -- answer = ms survived (client-measured); 100·(1 − e^(−s/5))
      v_a := least(60000, greatest(0, coalesce((p_answer #>> '{}')::float8, 0)));
      v_err := v_a / 1000; v_score := round(100 * (1 - exp(-v_err / 5)));
      v_exp := 'Has aguantat ' || replace(round(v_err::numeric, 1)::text, '.', ',') || ' s';
    elsif v_game = 'track' then
      v_a := coalesce((p_answer #>> '{}')::float8, 0);
      v_err := round(abs(v_a - (pr->>'land')::float8)); v_score := tv_gauss(v_err, 60); -- whole units, as shown
      v_exp := 'Has marcat ' || round(v_err::numeric) || case when v_a < (pr->>'land')::float8 then ' massa a l''esquerra' else ' massa a la dreta' end || ' (d''un camp de 800)';
    else -- tempo: 8 tap times (ms after the last reference beat). Same as tempoStats() in logic.ts:
         -- rhythm only: mean |interval − beat| over 8 intervals (the 1st from the last reference beat, t = 0), tol 40 ms
      v_I := 60000.0 / (pr->>'bpm')::float8;
      if jsonb_typeof(p_answer) <> 'array' or jsonb_array_length(p_answer) < 8 then
        v_score := 0; v_exp := 'Només ' || coalesce(jsonb_array_length(p_answer), 0) || ' de 8 tocs';
      else
        with t as (select 0::float8 v, 0::bigint k
                   union all select x.v::float8, x.k from jsonb_array_elements_text(p_answer) with ordinality x(v, k) where x.k <= 8),
             i as (select v - lag(v) over (order by k) gap from t)
        select avg(abs(gap - v_I)), avg(gap) into v_err, v_mean from i where gap is not null;
        v_score := tv_gauss(round(v_err), 40); -- to the ms, as shown
        v_exp := 'Objectiu: un toc cada ' || round(v_I::numeric) || ' ms · tu: cada ' || round(v_mean::numeric) || ' ms, error entre tocs ±'
          || round(v_err::numeric) || ' ms';
      end if;
    end if;
    -- angle and fraccions: 20 s to answer (TIME_MS in games.tsx; the app sends what you have at 20 s, + 2.5 s grace for the network)
    if v_game in ('angle', 'split') and v_ms > 22500 then v_score := 0; v_exp := 'Temps esgotat (20 s)'; end if;
  end if;

  update tv_plays set answered_at = clock_timestamp(), answer = p_answer, correct = v_correct, score = v_score, ms = v_ms
    where day = v_day and idx = p_idx and member_id = v_me;
  return jsonb_build_object('score', v_score, 'correct', v_correct, 'ms', v_ms, 'timeout', v_timeout, 'expected', v_exp);
exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception 'resposta_invalida';
end $fn$;

create or replace function tv_history(p_limit int default 400) returns table(day date, kind text, game text, board jsonb, wild jsonb)
language sql stable security definer set search_path = public, extensions as $fn$
  select d.day, d.kind, d.game, coalesce((
    select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'score', b.score, 'ms', b.ms, 'answered', b.answered, 'p2', b.p2, 't2', b.t2))
    from (
      select m.member_id, coalesce(sum(p.score), 0) score, coalesce(sum(p.score) filter (where i.data ? 'game' and i.data->>'game' not in ('milio', 'signe')), 0) p2, -- p2: Superdiumenge, points of the Rauxa test
             coalesce(sum(coalesce(p.ms, coalesce((i.data->>'limit_s')::int * 1000, 0))) filter (where coalesce(i.data->>'game', '') not in ('paperera', 'milio', 'mida', 'noms')), 0)::int ms,
             coalesce(sum(coalesce(p.ms, 20)) filter (where i.data->>'game' = 'paperera'), 0)::int t2, -- t2: paper bin attempts
             count(p.answered_at)::int answered
      from (select distinct member_id from tv_plays where day = d.day) m
      cross join tv_items i
      left join tv_plays p on p.day = d.day and p.idx = i.idx and p.member_id = m.member_id
      where i.day = d.day
      group by m.member_id
    ) b), '[]'::jsonb),
    case when d.kind = 'super' then (select jsonb_object_agg(w.member_id, w.kind) from tv_wild w where w.day = d.day) end
  from tv_days d where d.day < eq_today_date() and is_member()
  order by d.day desc limit p_limit
$fn$;

create or replace function tv_board(p_day date) returns jsonb
language sql stable security definer set search_path = public, extensions as $fn$
  select coalesce((select coalesce((
    select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'score', b.score, 'ms', b.ms, 'answered', b.answered, 'p2', b.p2, 't2', b.t2))
    from (
      select m.member_id, coalesce(sum(p.score), 0) score, coalesce(sum(p.score) filter (where i.data ? 'game' and i.data->>'game' not in ('milio', 'signe')), 0) p2, -- p2: Superdiumenge, points of the Rauxa test
             coalesce(sum(coalesce(p.ms, coalesce((i.data->>'limit_s')::int * 1000, 0))) filter (where coalesce(i.data->>'game', '') not in ('paperera', 'milio', 'mida', 'noms')), 0)::int ms,
             coalesce(sum(coalesce(p.ms, 20)) filter (where i.data->>'game' = 'paperera'), 0)::int t2, -- t2: paper bin attempts
             count(p.answered_at)::int answered
      from (select distinct member_id from tv_plays where day = p_day) m
      cross join tv_items i
      left join tv_plays p on p.day = p_day and p.idx = i.idx and p.member_id = m.member_id and p.answered_at is not null
      where i.day = p_day
      group by m.member_id
    ) b), '[]'::jsonb)
  where is_member() and (p_day < eq_today_date() or tv_finished(p_day, current_member()))), '[]'::jsonb) -- today's table only once you've played
$fn$;

revoke execute on function tv_ensure_day(date) from public, anon, authenticated;
commit;

-- Ha de sortir: signe+noms | 78
select tv_super_for(date '2027-01-03') as superdiumenge, (select count(*) from tv_actualitat) as preguntes_actualitat;
