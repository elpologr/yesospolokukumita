// PROYECTO: Yesos Polo Kukúmita · Ruta: modulos/temas-busqueda.js. Se carga ANTES de app.js.
// Diccionario de temas para el buscador: si alguien busca «vaquero», también salen productos cuyo NOMBRE contenga
// vaca, caballo, toro, bota, sombrero… sin que tengas que etiquetar nada producto por producto.
//
// CÓMO AGREGAR TEMAS TUYOS: baja hasta el bloque «TEMAS_PROPIOS» y agrega una línea:
//     ['palabras que busca la gente', 'palabras que debe encontrar en el nombre'],
// Todo separado por comas, sin acentos ni mayúsculas (da igual si las pones: se ignoran).
// Compara PALABRAS COMPLETAS, con plural opcional: «dora» no encuentra «dorado» y «rana» no encuentra «granada».
(function () {
  'use strict';

  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }
  function lista(s) {
    return norm(s).split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function singular(p) {
    if (p.length > 4 && /es$/.test(p) && /(ion|or|z|l|r|d)es$/.test(p)) return p.slice(0, -2);
    if (p.length > 3 && /s$/.test(p)) return p.slice(0, -1);
    return p;
  }
  function escapar(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  // [ 'lo que busca la gente (sinónimos)', 'lo que se busca en el nombre del producto' ]
  var TEMAS_BASE = [
    // ── Estilos y tradiciones ──
    ['vaquero,vaquera,cowboy,western,oeste,charro,rancho,ranchero', 'vaca,toro,caballo,bota,botas,sombrero,lazo,herradura,cactus,sheriff,charro,charra,rancho,gallo,jaripeo'],
    ['muertos,dia de muertos,catrina,calavera,altar de muertos', 'catrina,calavera,calaca,ofrenda,cempasuchil,pan de muerto,alebrije,sugar skull,esqueleto'],
    ['navidad,navideno,navidena,navidenos,christmas', 'santa,santa claus,noel,reno,renos,duende,pino,nacimiento,pastorela,campana,muneco de nieve,nieve,estrella,esfera,trineo,cascanueces,grinch'],
    ['arbol,arboles,arbolito,arbolitos', 'pino,pinos,pino navideno,abeto,abetos'],
    ['pino,pinos,pinito,pinitos,abeto,abetos', 'arbol de navidad,arbol navideno,arbolito de navidad,arbolito navideno,abeto,abeto navideno'],
    ['halloween,terror,brujas,espeluznante', 'bruja,calabaza,fantasma,murcielago,arana,vampiro,momia,zombie,zombi,frankenstein,telarana,esqueleto,gato negro,drácula,dracula'],
    ['mexicano,mexicana,mexico,folklor,folklorico,artesanal mexicano', 'catrina,alebrije,charro,mariachi,sombrero,aguila,nopal,chile,piñata,pinata,huichol,talavera,otomi,tehuana,guadalupana,xoloitzcuintle,tequila,maracas,calavera'],
    ['mariachi,musical,instrumento', 'guitarra,guitarron,violin,trompeta,maracas,piano,arpa,tambor,bocina,nota,notas,microfono,vinil,disco'],
    ['pascua,semana santa,conejo de pascua', 'conejo,huevo,huevos,canasta,pollito,cordero,cruz'],
    ['san valentin,romantico,romantica,enamorados,novios,14 de febrero', 'corazon,corazones,cupido,rosa,rosas,anillo,beso,besos,pareja,novios,te amo,love,amor,osito,cisne,cisnes'],
    ['boda,bodas,novia,casamiento,matrimonio,xv anos,quinceanera,quince anos', 'novia,novio,novios,anillo,anillos,corona,tiara,corsage,ramo,copas,cisne,cisnes,paloma,palomas,zapatilla,zapatillas,vestido,pastel,quince'],
    ['bautizo,bautizos,comunion,primera comunion,confirmacion,presentacion', 'angel,angeles,angelito,angelitos,cruz,biblia,caliz,paloma,pila,concha,rosario,cirio,cordero'],
    ['baby shower,bebe,recien nacido,nacimiento bebe,maternidad', 'bebe,biberon,chupon,carriola,cuna,pañal,panal,osito,elefante,jirafa,cigueña,ciguena,zapatito,zapatitos,sonaja,patito'],
    ['cumpleanos,fiesta,festejo,celebracion,aniversario', 'pastel,globo,globos,regalo,regalos,corona,confeti,piñata,pinata,cupcake,vela,numero'],
    ['dia de las madres,mama,madre,mamá', 'corazon,rosa,rosas,flor,flores,mama,madre,angel,ramo,maceta'],
    ['dia del padre,papa,padre,papá', 'papa,padre,corbata,bigote,herramienta,herramientas,balon,trofeo,llave'],
    ['independencia,patrio,patria,fiestas patrias,16 de septiembre,viva mexico', 'bandera,aguila,nopal,hidalgo,campana,sombrero,charro,mariachi,catrina,chile,pozole'],
    ['dia del maestro,maestra,maestro,profesor,profesora,graduacion,egresado', 'libro,libros,manzana,lapiz,mochila,birrete,diploma,toga,pizarron,regla,globo terraqueo,buho,libreta,escuela'],
    // ── Religioso y espiritual ──
    ['religioso,religiosa,catolico,catolica,cristiano,cristiana,iglesia', 'virgen,guadalupe,guadalupana,cristo,jesus,jesucristo,santa,santo,angel,angeles,cruz,crucifijo,rosario,nacimiento,sagrado corazon,nino dios,ninodios,san judas,judas tadeo,san miguel,arcangel,malverde,santo nino,divina providencia,altar,capilla,biblia,paloma,espiritu santo,caliz,cirio'],
    ['budismo,buda,zen,meditacion,meditar,oriental,feng shui', 'buda,budas,buddha,ganesha,ganesh,lotus,loto,mandala,pagoda,bonsai,bambu,elefante,dragon,fuente,campana,mantra,yin,yang,incienso,namaste'],
    ['fortuna,suerte,prosperidad,dinero,abundancia,riqueza,buena suerte,atraer dinero', 'buda,gato de la suerte,maneki,maneki neko,dragon,trebol,herradura,moneda,monedas,sapo,rana,elefante,ganesha,tortuga,pez,carpa,koi,lingote,olla,lakshmi,fortuna,pixiu,hotei,lucky,abundancia,cuarzo,pirámide,piramide'],
    ['esoterico,esoterica,mistico,mistica,espiritual,chakras,reiki,hechizo,santeria', 'ojo turco,ojo de dios,hamsa,mano de fatima,piramide,cuarzo,amatista,cristal,cristales,mandala,luna,sol,tarot,bola de cristal,pentaculo,estrella,arbol de la vida,chakra,sahumerio,sahumador,copal,cauldron,caldero,altar,velas,runa,runas,angel,hada,hadas,gnomo,duende'],
    ['hindu,india,hinduismo', 'ganesha,ganesh,shiva,krishna,lakshmi,hanuman,kali,durga,buda,loto,mandala,elefante,sarasvati'],
    ['egipcio,egipcia,egipto,faraon,faraones', 'anubis,horus,cleopatra,nefertiti,faraon,esfinge,piramide,escarabajo,ankh,sarcofago,momia,gato egipcio,bastet,osiris,isis,cobra'],
    ['griego,griega,grecia,romano,romana,roma,mitologia,mitologico,dioses griegos', 'zeus,atenea,apolo,afrodita,poseidon,hades,hermes,pegaso,minotauro,medusa,centauro,columna,columnas,partenon,venus,cupido,david,discobolo,busto,laurel,hercules,titan,sirena,esfinge'],
    ['celta,vikingo,vikingos,nordico,nordica,medieval,caballero,castillo', 'dragon,espada,escudo,armadura,castillo,corona,trono,vikingo,caballero,casco,hacha,martillo,thor,odin,runa,runas,rey,reina,principe,princesa,trebol,calderon,grial,merlin,arturo'],
    ['maya,aztecas,azteca,prehispanico,prehispanica,mesoamericano,mexica,olmeca', 'maya,azteca,aztecas,piramide,quetzalcoatl,serpiente emplumada,jaguar,aguila,calendario azteca,calendario maya,chac mool,tlaloc,xolotl,guerrero,quetzal,penacho,codice,tzompantli,olmeca,cabeza olmeca,coatlicue,huitzilopochtli,xoloitzcuintle'],
    // ── Fantasía ──
    ['fantasia,fantasticos,fantastica,magico,magica,cuento,cuentos de hadas,fabula,princesas,fantasioso', 'dragon,unicornio,hada,hadas,duende,gnomo,gnomos,sirena,castillo,princesa,principe,mago,bruja,pegaso,fenix,troll,elfo,elfa,grifo,hongo,varita,corona,caldero,hechizo,libro de hechizos,calabaza carroza'],
    ['dragon,dragones,reptil', 'dragon,dragones,wyvern,fenix,serpiente,lagarto,dinosaurio,kaiju,godzilla,toothless,drogon'],
    ['sirena,sirenas,oceano,playa,costa,nautico,nautica,mariscos,tropical', 'sirena,pez,peces,delfin,ballena,tiburon,pulpo,caracol,concha,conchas,estrella de mar,cangrejo,tortuga,ancla,timon,barco,faro,coral,medusa,caballito de mar,ola,olas,foca,morsa,pinguino,langosta,camaron,salmon,palmera,coco'],
    ['bosque,naturaleza,silvestre,rustico,rustica,campestre,granja,vida salvaje', 'arbol,arboles,hongo,hongos,seta,setas,ciervo,venado,zorro,ardilla,oso,lobo,buho,tronco,hoja,hojas,pino,champinon,gnomo,mariposa,abeja,panal,colmena,conejo,erizo,jabali,bellota,helecho,musgo,nido,rama,troncos,leña'],
    ['granja,animales de granja,rancho', 'vaca,cerdo,puerco,cochino,gallina,gallo,pollo,pollito,oveja,borrego,cordero,caballo,burro,pato,ganso,cabra,chivo,granero,tractor,espantapajaros,mula,pavo,guajolote,cerdito'],
    ['selva,safari,africa,africano,africana,animales salvajes,zoologico,zoo,jungla', 'leon,leona,tigre,elefante,jirafa,cebra,hipopotamo,rinoceronte,mono,monos,gorila,chimpance,orangutan,pantera,jaguar,leopardo,guepardo,cocodrilo,serpiente,loro,tucan,guacamaya,flamenco,avestruz,koala,panda,canguro,cebra,suricata,camello,oso hormiguero,perezoso,lemur'],
    ['mascotas,mascota,perro,perros,gato,gatos,gatito,perrito,cachorro,cachorros,minino,lomito', 'perro,perros,perrito,perrita,cachorro,gato,gatos,gatito,gatita,gata,bulldog,pug,chihuahua,husky,labrador,golden,pastor aleman,dalmata,schnauzer,poodle,dachshund,salchicha,siames,persa,hueso,huella,huellas,pecera,pez,hamster,conejo,tortuga,loro,perico,canario,cuy'],
    ['pajaros,pajaro', 'ave,aves,pajaro,pajaros,paloma,aguila,buho,lechuza,loro,perico,tucan,guacamaya,colibri,flamenco,pavo real,pavorreal,cisne,pato,ganso,gallina,gallo,cardenal,canario,pelicano,gaviota,pinguino,halcon,cuervo,garza,kiwi,avestruz,cigüeña,ciguena,nido'],
    ['insectos,bichos,mariposas,mariposa,jardin,abejas', 'mariposa,mariposas,abeja,abejas,catarina,mariquita,libelula,luciernaga,hormiga,escarabajo,grillo,saltamontes,mosca,avispa,oruga,caracol,arana,alacran,mantis,panal,colmena'],
    ['dinosaurios,dinosaurio,prehistorico,prehistoria,jurasico,jurasica', 'dinosaurio,dinosaurios,t-rex,trex,tiranosaurio,triceratops,brontosaurio,velociraptor,estegosaurio,pterodactilo,mamut,fosil,hueso,huevo,volcan,mastodonte,raptor'],
    ['felinos,gatos grandes', 'gato,gatos,gatito,leon,leona,tigre,pantera,jaguar,leopardo,guepardo,lince,puma,siames,persa,felino,tigresa'],
    // ── Personajes y entretenimiento (nombres genéricos que sí se usan en nombres de producto) ──
    ['personajes,personaje,caricatura,caricaturas,dibujos,animados,animacion,cartoon,infantil,infantiles', 'mickey,minnie,donald,goofy,pluto,winnie,pooh,tigger,piglet,bambi,dumbo,simba,nala,timon,pumba,stitch,lilo,olaf,elsa,anna,moana,mulan,rapunzel,bella,ariel,cenicienta,blancanieves,aurora,jasmine,aladdin,woody,buzz,nemo,dory,marlin,mike,sulley,wall-e,lightning,mcqueen,mater,cars,shrek,fiona,burro,gato con botas,minion,minions,gru,kung fu panda,tom,jerry,bugs bunny,lola bunny,daffy,porky,piolin,silvestre,coyote,correcaminos,scooby,scooby doo,tazmania,pink panther,pantera rosa,snoopy,charlie brown,garfield,popeye,betty boop,hello kitty,kitty,kuromi,my melody,cinnamoroll,pompompurin,pochacco,badtz-maru,sanrio'],
    ['disney,princesas disney,pixar', 'mickey,minnie,donald,goofy,pluto,winnie,pooh,tigger,piglet,bambi,dumbo,simba,nala,timon,pumba,stitch,lilo,olaf,elsa,anna,moana,mulan,rapunzel,bella,ariel,cenicienta,blancanieves,aurora,jasmine,aladdin,woody,buzz,nemo,dory,marlin,mike,sulley,wall-e,lightning,mcqueen,mater,coco,miguel,dante,hector,remy,ratatouille,carl,russell,inside out,alegria,tristeza,encanto,mirabel,bruno,isabela,luisa,tiana,pocahontas,hercules,tarzan,pinocho,campanita,tinker bell,peter pan,capitan garfio,maleficent,malefica,cruella,ursula,genio,sebastian,flounder,maui,baymax'],
    ['super heroes,superheroes,superheroe,heroe,heroes,comic,comics,marvel,dc', 'superman,batman,robin,flash,aquaman,wonder woman,mujer maravilla,linterna verde,joker,harley quinn,catwoman,spiderman,spider-man,hombre arana,iron man,ironman,hulk,thor,capitan america,viuda negra,hawkeye,ojo de halcon,black panther,pantera negra,doctor strange,thanos,loki,deadpool,wolverine,groot,rocket,star-lord,gamora,drax,venom,miles morales,spider gwen,antman,capitana marvel,vision,scarlet witch,bruja escarlata,ultron,shazam,cyborg,supergirl,batgirl,nightwing,flash,green lantern'],
    ['anime,manga,japones,japonesa,japon,otaku,kawaii,chibi,shonen', 'goku,vegeta,gohan,trunks,piccolo,krillin,freezer,cell,majin buu,naruto,sasuke,sakura,kakashi,itachi,hinata,luffy,zoro,nami,sanji,chopper,ace,law,ichigo,rukia,eren,mikasa,levi,armin,tanjiro,nezuko,zenitsu,inosuke,gojo,itadori,sukuna,nobara,megumi,deku,bakugo,todoroki,all might,saitama,genos,light,ryuk,edward elric,alphonse,pikachu,sailor moon,usagi,totoro,ghibli,chihiro,sin cara,kaonashi,sin rostro,howl,kiki,ponyo,doraemon,nobita,shin chan,shinchan,hello kitty,kuromi,cinnamoroll,my melody,pochacco,pompompurin,sanrio,maneki neko,daruma,kokeshi,kitsune,tanuki,samurai,ninja,geisha,sakura,kimono,sushi,onigiri,ramen,bonsai,tori,origami'],
    ['pokemon,pokémon,videojuegos,videojuego,gamer,gaming,consola,nintendo', 'pikachu,charmander,bulbasaur,squirtle,eevee,snorlax,mewtwo,mew,jigglypuff,psyduck,gengar,charizard,blastoise,venusaur,meowth,togepi,lucario,gyarados,pokebola,pokeball,mario,luigi,peach,bowser,yoshi,toad,donkey kong,diddy kong,zelda,link,ganon,kirby,sonic,tails,knuckles,eggman,pacman,pac-man,fantasma,tetris,minecraft,creeper,steve,enderman,among us,fortnite,roblox,control,joystick,palanca,arcade,consola,cartucho,game boy,gameboy,fall guys,sackboy,crash,spyro,kratos,master chief,pixel,pixelado,8 bits,8bit'],
    ['star wars,guerra de las galaxias,sci-fi,ciencia ficcion,espacial,galaxia,universo,astronauta,cosmos,planetas,alien,alienigena,extraterrestre,ovni,marcianos', 'yoda,baby yoda,grogu,mandalorian,mandaloriano,darth vader,vader,stormtrooper,r2d2,c3po,bb-8,bb8,chewbacca,han solo,leia,luke,obiwan,obi-wan,halcon milenario,estrella de la muerte,sable de luz,ewok,jedi,sith,alien,extraterrestre,ovni,platillo,cohete,nave,astronauta,planeta,planetas,saturno,marte,tierra,luna,sol,estrella,estrellas,galaxia,cometa,satelite,telescopio,robot,robots,androide,cyborg,terminator,transformers,optimus,bumblebee,megatron,wall-e,eva,dalek,tardis,spock,enterprise,vulcano,borg'],
    ['harry potter,magos,hogwarts,mago,hechiceria,varita', 'harry,hermione,ron,dumbledore,snape,voldemort,hagrid,dobby,hedwig,buckbeak,sombrero seleccionador,snitch,snitch dorada,escoba,varita,hogwarts,gryffindor,slytherin,hufflepuff,ravenclaw,quidditch,pocion,caldero,hechizo,mago,hechicero,gandalf,saruman,frodo,gollum,legolas,aragorn,gimli,anillo unico,smaug,hobbit,sauron,merlin,rincewind'],
    ['terror,pelicula de terror,horror,asesino,asesinos,slasher,macabro,siniestro,gotico,gotica', 'freddy,jason,michael myers,chucky,annabelle,pennywise,payaso,payasos,pinhead,leatherface,ghostface,scream,saw,jigsaw,billy,la monja,valak,candyman,predator,alien,xenomorfo,nosferatu,dracula,vampiro,hombre lobo,licantropo,frankenstein,momia,zombie,zombi,bruja,fantasma,muñeca,muneca,craneo,esqueleto,calavera,ataud,tumba,lapida,cementerio,guadaña,guadana,parca,muerte,demonio,diablo,satanas,lucifer,gargola,murcielago,cuervo,cuervos,telaraña,telarana,sangre,hacha,motosierra,cuchillo'],
    ['series,serie,television,netflix,peliculas,pelicula', 'stranger things,eleven,demogorgon,squid game,juego del calamar,breaking bad,heisenberg,walter white,game of thrones,juego de tronos,rey de la noche,daenerys,jon snow,tyrion,friends,the office,simpsons,simpson,homero,bart,lisa,marge,maggie,family guy,padre de familia,peter,stewie,south park,cartman,kenny,rick,morty,rick y morty,bob esponja,patricio,calamardo,sandy,don cangrejo,plankton,gary,hora de aventura,finn,jake,steven universe,gumball,los padrinos magicos,jimmy neutron,dexter,johnny bravo,las chicas superpoderosas,ben 10,pinky,cerebro,looney tunes,hanna barbera,picapiedra,pedro picapiedra,pablo marmol,dino,yogui,boo boo,chavo,chavo del 8,chapulin,chapulin colorado,kiko,chilindrina,quico,don ramon,doña florinda,profesor jirafales,tripilin,clavillazo'],
    ['futbol,soccer,deporte,deportes,balon,balones,seleccion,mundial', 'balon,pelota,porteria,portero,trofeo,copa,medalla,tenis,tenis deportivo,pelota de futbol,estadio,tarjeta roja,tarjeta amarilla,silbato,jersey,playera,camiseta,cleats,tacos,guantes,casco,campeon,jugador,jugadores,futbolista,futbol,basquetbol,basketball,canasta,aro,beisbol,bat,guante,pelota de beisbol,tenis,raqueta,golf,palo de golf,hockey,boxeo,guantes de boxeo,ring,luchador,lucha libre,mascara,mascara de luchador,corredor,ciclista,bicicleta,pesas,gym,gimnasio'],
    ['lucha libre,luchador,luchadores,mascara,mascaras,mexicana lucha,aaa,cmll', 'luchador,luchadores,mascara,mascaras,santo,el santo,blue demon,mil mascaras,rey misterio,rey mysterio,atlantis,mistico,sin cara,cinturon,campeon,ring,cuadrilatero,capa,lucha,rudo,tecnico,hijo del santo,fishman,octagon,psicosis,perro aguayo,el hijo del perro aguayo,el solitario,tinieblas'],
    ['musica rock,rock,metal,heavy metal,punk,rockero,rockera,hard rock,grunge,concierto,cantante,musico', 'guitarra,guitarra electrica,bajo,bateria,microfono,vinil,disco,casete,radio,bocina,audifonos,piano,teclado,violin,trompeta,saxofon,acordeon,harmonica,maracas,tambor,nota,notas,pentagrama,corchea,cantante,mariachi,banda,rockero,calavera,craneo,rayo,llama,fuego,beatles,queen,rolling,metallica,acdc,ac dc,nirvana,pink floyd,kiss,iron maiden,led zeppelin,bon jovi,guns,guns n roses,pantera,slipknot,linkin park,oasis,blur,radiohead,coldplay,bts,blackpink,exo,twice,stray kids,seventeen,army,blink'],
    // ── Casa, cocina y espacios ──
    ['cocina,comida,gastronomia,restaurante,chef,cocinero,cocinera,panaderia,pasteleria,reposteria,cafe,cafeteria,taqueria,cantina,cerveza,vino', 'taza,tazas,plato,platos,cuchara,tenedor,cuchillo,olla,sarten,cazuela,jarra,vaso,copa,cafetera,cafe,tetera,tapa,tazon,molcajete,tortilla,tortillera,comal,mortero,hamburguesa,pizza,hot dog,hotdog,sushi,taco,tacos,chile,aguacate,jitomate,tomate,limon,naranja,manzana,fresa,pera,platano,uva,sandia,pina,mango,coco,cereza,durazno,elote,mazorca,maiz,pan,pastel,cupcake,dona,donas,donut,helado,paleta,galleta,galletas,chocolate,dulce,dulces,caramelo,paleta,botella,cerveza,vino,tequila,mezcal,barril,chef,cocinero,delantal,gorro,batidor,rodillo,espatula,pinzas'],
    ['plantas,planta,maceta,macetas,jardin,jardineria,jardinera,floreria,flores,flor,suculentas,suculenta,cactus,macetero,macetita', 'maceta,macetas,macetero,jardinera,planta,plantas,flor,flores,rosa,rosas,tulipan,tulipanes,girasol,girasoles,margarita,margaritas,lirio,lirios,orquidea,orquideas,loto,cactus,suculenta,suculentas,helecho,hoja,hojas,bonsai,arbol,hongo,pasto,lavanda,jazmin,maguey,agave,nopal,palma,palmera,monstera,pothos,ramo,corona,arreglo,centro,bouquet,petalo,petalos,tallo,capullo,trebol,hierba,hierbas,verde,eucalipto'],
    ['bano,baño,spa,relajacion,aromaterapia,aromas', 'jabonera,jabon,toallero,vaso,cepillo,dispensador,esponja,vela,velas,incienso,aroma,difusor,esencia,aceite,sal,sales,bomba de bano,albornoz,spa,vaporizador,sahumerio,sahumador,fuente,cascada,bambu,piedra,piedras'],
    ['joyeria,joyero,alhajero,anillos,accesorios,bisuteria,collar,collares,aretes,pulseras,reloj,relojes', 'alhajero,joyero,anillo,anillos,collar,collares,arete,aretes,pulsera,pulseras,dije,dijes,corona,tiara,diadema,reloj,broche,prendedor,cadena,perla,perlas,diamante,gema,gemas,cofre,cajita,caja,espejo,peine,cepillo,perfumero,perfume,mano,maniqui'],
    ['escritorio,oficina,papeleria,organizador,organizar,libros,lectura', 'portalapices,portaplumas,lapicero,lapiz,pluma,libro,libros,sujetalibros,sujeta libros,libreta,agenda,calendario,reloj,lampara,tintero,sello,portaretrato,porta retrato,portafolio,tarjetero,clip,clips,engrapadora,regla,compas,escuadra,globo terraqueo,mapamundi,lupa,microscopio,busto,trofeo,buho,pluma de ave'],
    ['souvenir,recuerdo,recuerdos,recuerdito,recuerditos,obsequio,recompensa', 'regalo,caja,moño,mono,lazo,corazon,estrella,trofeo,medalla,placa,figura,miniatura,llavero,iman,imán,portallaves,portarretrato,taza,imanes,llaveros'],
    ['gamer,setup,decoracion cuarto,estanteria', 'adorno,adornos,figura,figuras,escultura,estatua,estatuilla,busto,florero,jarron,vasija,cuenco,tazon,plato decorativo,centro de mesa,fuente,cascada,lampara,candil,candelabro,portavelas,porta velas,candelero,repisa,reloj,espejo,cuadro,marco,mural,relieve,placa,platon,charola,bandeja,pedestal,columna,macetero,macetas'],
    ['iluminacion,lampara,lamparas,vela,velas,velador,veladora,candelabro,candelabros,porta velas,portavelas,candil,farol,faroles,linterna', 'vela,velas,veladora,veladoras,portavelas,porta velas,candelabro,candelabros,candelero,candil,lampara,farol,faroles,linterna,luz,lamparita,cirio,cirios,pabilo,cera,aroma,vitrolero,vaso votivo,velon,antorcha,fanal,candileja,mechero'],
    ['astrologia,zodiaco,signos,horoscopo,estrellas,constelaciones', 'sol,soles,luna,lunas,estrella,estrellas,cometa,planeta,saturno,marte,jupiter,venus,tierra,galaxia,constelacion,zodiaco,aries,tauro,geminis,cancer,leo,virgo,libra,escorpio,sagitario,capricornio,acuario,piscis,nube,nubes,arcoiris,arco iris,rayo,trueno,lluvia,gota,gotas,copo,copos,nieve,celestial,cielo,eclipse,aurora'],
    ['cristales,minerales,cuarzo,gemas,geodas,mineral,gema', 'cuarzo,amatista,citrino,obsidiana,turmalina,jade,ojo de tigre,lapislazuli,lapis,malaquita,selenita,pirita,fluorita,rodocrosita,topacio,rubi,esmeralda,zafiro,diamante,perla,opalo,coral,ambar,geoda,piedra,piedras,cristal,cristales,roca,rocas,mineral,gema,gemas,cantera,marmol,onix,granito,pizarra'],
    ['arquitectura,edificios,edificio,construccion,casita,monumentos,monumento,ruinas,templos,templo,iglesias,iglesia,catedral,castillos', 'casa,casas,casita,casitas,castillo,torre,puente,catedral,iglesia,templo,capilla,pagoda,faro,molino,granero,cabaña,cabana,cabana,choza,hacienda,palacio,fortaleza,muralla,columna,arco,fuente,monumento,angel de la independencia,torre eiffel,pisa,coliseo,estatua de la libertad,big ben,taj mahal,cristo redentor,machu picchu,pirámides,piramides,chichen itza,teotihuacan,zocalo,palacio de bellas artes'],
    ['transporte,vehiculo,vehiculos,vehicular,autos,auto,carro,carros,coche,coches,camion,camiones,moto,motos,trenes,tren,aviones,avion,barcos,barco,bicicleta,bicicletas,trafico,vialidad', 'auto,carro,coche,camion,camioneta,moto,motocicleta,bicicleta,tren,locomotora,avion,helicoptero,barco,velero,lancha,submarino,bote,canoa,trineo,patineta,patin,autobus,camion,taxi,ambulancia,bombero,patrulla,tractor,excavadora,grua,volquete,volteo,cohete,nave,ferrocarril,furgoneta,jeep,tanque,carroza,carreta,carretilla,diligencia,carruaje,volkswagen,vocho,beetle,combi,mustang,camaro,ferrari,lamborghini,porsche,mercedes,bmw,audi,toyota,honda,nissan,ford'],
    ['oficios,profesiones,profesion,trabajador,trabajadores,empleo,doctor,medico,enfermera,policia,bombero,carpintero,albanil,mecanico,panadero,pintor,artista,abogado,arquitecto,ingeniero,contador,veterinario,dentista,piloto,chef,musico,mago,payaso', 'doctor,doctora,medico,medica,enfermera,enfermero,policia,bombero,carpintero,albanil,mecanico,panadero,pintor,pintora,artista,abogado,abogada,arquitecto,ingeniero,contador,veterinario,dentista,piloto,chef,musico,mago,payaso,soldado,marinero,pirata,astronauta,granjero,pescador,minero,cantinero,mesero,mesera,cocinero,barbero,peluquero,cartero,juez,balanza,martillo,herramienta,herramientas,llave,tuerca,engrane,engranes,clavo,serrucho,sierra,hacha,pala,pico,casco,estetoscopio,jeringa,pastilla,diente,muela,sonrisa,brocha,paleta de pintor,caballete,lienzo,balanza de justicia,toga,mazo,libro de leyes'],
    ['otoño,otono,primavera', 'nube,nubes,sol,luna,lluvia,gota,gotas,paraguas,sombrilla,arcoiris,arco iris,rayo,trueno,nieve,copo,copos,hielo,viento,tormenta,hoja,hojas,calabaza,flor,flores,mariposa,abeja,pasto,pino,mitones,bufanda,gorro,guantes,chocolate caliente,chimenea,tulipan,girasol,pastel,sandia,helado,paleta,playa,palmera,chancla,chanclas,sandalia,sandalias,bikini,traje de bano,sombrilla de playa,sol,piscina,alberca'],
    ['pueblos magicos,michoacan,morelia,patzcuaro,purepecha,tarasco,tarasca,uruapan,tzintzuntzan,janitzio,paracho,michoacano,michoacana,mexico lindo', 'purepecha,tarasco,tarasca,mariposa monarca,monarca,guitarra,guitarra de paracho,violin,cobre,jarron,mascara,mascaras,mascara de parachicos,viejitos,danza de los viejitos,viejito,viejitos,catrina,calavera,ofrenda,mariposa,pescado blanco,pescador,red,redes,janitzio,morelos,morelia,acueducto,catedral,cantera,tarasca,tarascos,huacal,trojes,troje,cazuela,olla,barro,barro vidriado,vidriado,tenencia'],
  ];

  // ═════════ TEMAS_PROPIOS: agrega aquí los tuyos (una línea por tema, no olvides la coma al final) ═════════
  var TEMAS_PROPIOS = [
    // ['palabras que busca la gente', 'palabras que debe encontrar en el nombre'],
    // Ejemplo: ['halloween,terror', 'calabaza,fantasma,bruja'],
  ];

  // Temas propios guardados desde ⚙️ → «Temas de búsqueda» (viven en la hoja, pestaña TemasBusqueda).
  // Se guardan también en el navegador para que la búsqueda los conozca desde el primer instante.
  var CACHE_PROPIOS = 'polo_temas_propios';
  var propios = [];
  function validarLista(l) {
    return (Array.isArray(l) ? l : []).filter(function (p) { return Array.isArray(p) && typeof p[0] === 'string' && typeof p[1] === 'string'; })
      .map(function (p) { return [p[0], p[1]]; });
  }
  try { var c0 = localStorage.getItem(CACHE_PROPIOS); if (c0) propios = validarLista(JSON.parse(c0)); } catch (e) {}

  function todos() { return TEMAS_BASE.concat(TEMAS_PROPIOS, propios); }

  // Índice: palabra clave (singular) → conjunto de términos relacionados. Se arma una sola vez (y se rehace si cambian los propios).
  var indice = null;
  function construir() {
    if (indice) return;
    indice = {};
    todos().forEach(function (par) {
      var claves = lista(par[0]);
      var rel = lista(par[1]);
      claves.forEach(function (c) {
        // Solo claves de una palabra: el buscador divide lo que escribe la gente en palabras sueltas
        if (c.indexOf(' ') !== -1) return;
        var k = singular(c);
        if (!indice[k]) indice[k] = [];
        rel.forEach(function (r) { if (indice[k].indexOf(r) === -1) indice[k].push(r); });
      });
    });
  }

  function fijarPropios(listaNueva, guardarCache) {
    propios = validarLista(listaNueva);
    indice = null;
    if (guardarCache) { try { localStorage.setItem(CACHE_PROPIOS, JSON.stringify(propios)); } catch (e) {} }
  }

  // Pide al Apps Script la lista actual (lectura pública). Devuelve una promesa que nunca falla.
  function cargarPropios() {
    var url = window.CONFIG && window.CONFIG.APPS_SCRIPT_URL;
    if (!url || typeof fetch !== 'function') return Promise.resolve(propios);
    return fetch(url + (url.indexOf('?') === -1 ? '?' : '&') + 'accion=temas', { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.ok && Array.isArray(j.temas)) fijarPropios(j.temas, true); return propios; })
      .catch(function () { return propios; });
  }

  // Caché de expresiones regulares: palabra completa con plural opcional (s / es)
  var cacheRe = {};
  function regDe(termino) {
    if (cacheRe[termino]) return cacheRe[termino];
    var partes = termino.split(/\s+/).map(escapar).join('\\s+');
    cacheRe[termino] = new RegExp('(^|[^a-z0-9])' + partes + '(?:es|s)?(?![a-z0-9])');
    return cacheRe[termino];
  }

  // ¿La palabra buscada (ya normalizada) es un tema que coincide con el texto del producto?
  function coincide(textoNormalizado, palabra) {
    construir();
    var rel = indice[singular(norm(palabra))];
    if (!rel) return false;
    var t = textoNormalizado;
    for (var i = 0; i < rel.length; i++) { if (regDe(rel[i]).test(t)) return true; }
    return false;
  }

  window.TemasBusqueda = {
    coincide: coincide,
    // Para depurar en la consola del navegador: TemasBusqueda.temas() → lista de palabras clave disponibles
    temas: function () { construir(); return Object.keys(indice).sort(); },
    relacionadas: function (p) { construir(); return (indice[singular(norm(p))] || []).slice(); },
    propios: function () { return propios.map(function (p) { return [p[0], p[1]]; }); },
    fijarPropios: fijarPropios,
    cargarPropios: cargarPropios,
    totalBase: function () { return TEMAS_BASE.length + TEMAS_PROPIOS.length; },
  };
  cargarPropios();   // al cargar la página: trae la lista más reciente sin bloquear nada
})();
