# 3D assety — generátory a licence

Všechny 3D modely jsou **parametrické generátory v TypeScriptu** (`src/render/models/`), textury procedurální
(ROADMAP, rozhodnutí 2026-12-14). Žádná herní grafika, žádné binární soubory v gitu. Rozhraní a pravidla:
[RENDER_3D.md](RENDER_3D.md), tasky [M3_TASKS.md](M3_TASKS.md).

Stav schválení: ⬜ rozpracováno · 👀 čeká na kontrolu v galerii · ✅ schváleno člověkem (datum) · ❌ vrátit.

## Generátory

| Generátor | Kategorie | Třídy objektů | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `rock.boulder` | rock | kameny na kopcích 206–209, 123 | `rocks.ts` | ✅ 2026-12-16 | balvan z deformovaného ikosaedru, `high` 320 / `low` 80 trojúhelníků; sníh na sněhu |
| `rock.outcrop` | rock | 147, 136, 210 | `rocks.ts` | ✅ 2026-12-16 | shluk 2–5 balvanů přes stopu, největší nejvyšší; mech/sníh na plochých stěnách |
| `rock.mountain` | rock | 134 | `rocks.ts` | ✅ 2026-12-16 | štít jako výšková mapa (1–2 vrcholy, hřebeny), kusy 1,7 dlaždice se překrývají do hřebene podle masky; rezavá skála + mech, sníh, pískovec, láva |
| `tree.broadleaf` | tree | 135, 155, 199 | `trees.ts` | ✅ 2026-12-16 | kmen + 3–6 hrudovitých chomáčů koruny, 40 % podzimních; na sněhu zasněžená koruna |
| `tree.conifer` | tree | 137 | `trees.ts` | ✅ 2026-12-16 | 3–5 pater kuželů s nepravidelným okrajem; na sněhu jehličí se sněhem |
| `tree.swamp` | tree | 211 | `trees.ts` | ✅ 2026-12-16 | nízký strom se širokou plochou korunou |
| `vegetation.shrub` | vegetation | 150 | `vegetation.ts` | ✅ 2026-12-16 | 2–4 chomáče listí u země; na sněhu zasněžené, v suchu občas suché |
| `vegetation.dead` | vegetation | 119 | `vegetation.ts` | ✅ 2026-12-16 | holý odumřelý strom, rekurzivní větvení (3 úrovně) |
| `vegetation.stump` | vegetation | 153 | `vegetation.ts` | ✅ 2026-12-16 | pařez se šikmým řezem a kořeny |
| `vegetation.flowers` | vegetation | 120, 32, 55 (zahrady, T60) | `vegetation.ts` | ✅ 2026-12-16 | trsy s pestrými květy (jeden materiál `petals`) |
| `vegetation.mushrooms` | vegetation | 129 | `vegetation.ts` | ✅ 2026-12-16 | shluk hub, hnědé tečkované klobouky |
| `vegetation.mandrake` | vegetation | 131 | `vegetation.ts` | ✅ 2026-12-16 | růžice dlouhých listů s pupenem |
| `vegetation.mound` | vegetation | 133 | `vegetation.ts` | ✅ 2026-12-16 | hrbolek hlíny, na sněhu sníh |
| `vegetation.log` | vegetation | 130 | `vegetation.ts` | ✅ 2026-12-16 | ležící kmen s řezy a pahýly větví |
| `resource.pile` | resource | 79 (typ = podtřída), 76 (typ ze seedu) | `resources.ts` | ✅ 2026-12-16 | dřevo (polena), rtuť (kovová nádoba), ruda (tmavé hroudy), síra (žlutá hromada), krystal (červené krystaly), drahokamy (4 barvy), zlato |
| `resource.chest` | resource | 101, 82 (na moři, T60) | `resources.ts` | ✅ 2026-12-16 | dřevěná truhla s klenutým víkem a zlatým kováním |
| `resource.flotsam` | resource | 29 | `resources.ts` | ✅ 2026-12-16 | prkna a sud na hladině (`float`) |
| `resource.campfire` | resource | 12 | `resources.ts` | ✅ 2026-12-16 | kruh kamenů, polena, svítící plamen |
| `building.mine` | building | 53 (typ = podtřída) | `buildings.ts` | ✅ 2026-12-16 | pila (dřevěný dům, kolo pily), alchymistova laboratoř (komín), rudný důl / sirný pahorek / krystalová jeskyně / zlatý důl (kopec s trámovým portálem, vozík nebo hromada), jezírko s drahokamy a chatrčí; vlajka vlastníka; průchod u vstupu (`gate`) |
| `building.dwelling` | building | 17, 20, 216–218 | `buildings.ts` | ✅ 2026-12-16 | skupina domků s náhodnými zdmi a střechami, podloubí nad vstupem, vlajka vlastníka (frakční vzhled až v M4) |
| `creature.hero` | creature | 34 (hrdinové na mapě) | `creatures.ts` + GLB | ✅ 2026-12-16 | **GLB** `public/models/hero-might.glb` (rytíř) a `hero-magic.glb` (mág): Meshy 6 Lite, **CC BY 4.0, autor Meshy**, ~5 k △, barva vlastníka přes `ownerHue`; procedurální záloha: kůň z primitiv, jezdec v brnění s kopím a štítem (síla) nebo v plášti s kloboukem a holí (magie), plášť, čabraka a korouhev v barvě vlastníka |
| `creature.monster` | creature | 54 (bytost = podtřída), 71–75, 162–164 (náhodná) | `creatures.ts` | ✅ 2026-12-17 | schválená jako procedurální záloha, dokud bytost nemá GLB (rozhodnutí T41, T45): postava, čtyřnožec (křídla, roh, více hlav), jezdec, plovoucí elementál; tvar a materiál podle id bytosti a frakce |
| `feature.crater` | terrain-feature | 118 | `features.ts` | ✅ 2026-12-16 | tmavá prohlubeň s okrajem z balvanů (láva / pískovec / tmavý kámen podle terénu) |
| `feature.lava-flow` | terrain-feature | 127 | `features.ts` | ✅ 2026-12-16 | kůra z lávového kamene se svítícími puklinami (výšková mapa přes stopu) |
| `feature.volcano` | terrain-feature | 158 | `features.ts` | ✅ 2026-12-16 | nízký kužel s kráterem plným lávy, lávové stružky po svahu, balvany u paty |
| `feature.reef` | terrain-feature | 161 | `features.ts` | ✅ 2026-12-16 | 2–4 skaliska z moře (`float`), řasy u hladiny |
| `feature.kelp` | terrain-feature | 125 | `features.ts` | ✅ 2026-12-16 | zvlněné zelené pruhy řas na hladině |
| `feature.cactus` | terrain-feature | 116 | `features.ts` | ✅ 2026-12-16 | ostnatá růžice (agáve) s občasným květním stvolem, někdy sloupovitý kaktus s rameny |
| `feature.dune` | terrain-feature | 148 | `features.ts` | ✅ 2026-12-16 | písečný val s hřebenem, prudší závětrnou stranou a čeřinami |
| `feature.hole` | terrain-feature | 124 | `features.ts` | ✅ 2026-12-17 | tmavá kruhová díra s nízkým valem vyhrabané hlíny (písek, sníh, popel podle terénu) a hroudami |
| `feature.moss` | terrain-feature | 132 | `features.ts` | ✅ 2026-12-17 | ploché polštáře mechu v nepravidelné skvrně |
| `building.town` | town | 98, 77 | `towns.ts` | ✅ 2026-12-17 | 12 frakcí vlastním stylem (hrad: kámen a břidlicové kužele; bašta: pískovec, zelené střechy, stromy; věž: mramor a zlaté kopule; peklo: rudé zdivo, černé jehlany, láva; nekropole: tmavý kámen, jehly, kostěné hroty; kobka: fialové zdivo, krystaly; pevnost: palisáda, strážní věže, hliněné chýše; tvrz: palisáda, došky, rybník; T88 čeká na schválení: soutok: mramor, modré krystaly, kapitol vznášející se koule se čtyřmi drahokamy; přístav: pískovec, červené tašky, rybník, kapitol maják se stěžněm; továrna: rezavé zdivo, kovové jehlany, kapitol hala s komíny a ozubeným kolem; bulwark: šedý kámen se sněhem, roubené domy s mechem, kapitol síň s rohy a zasněženou věží) × opevnění vesnice / pevnost / citadela / hrad, kapitol jako dominanta, cech mágů o tolika patrech, kolik má úrovní (T63); galerie „Města“ |
| `visitable.artifact` | visitable | 5, 65–69, 93 | `visitables.ts` | ✅ 2026-12-17 | kamenný podstavec s předmětem ze seedu: meč, koule, koruna, amulet (T60) |
| `visitable.obelisk` | visitable | 57 | `visitables.ts` | ✅ 2026-12-17 | čtyřboká jehla z tmavého kamene se zlatým hrotem na stupních |
| `visitable.learning-stone` | visitable | 100 | `visitables.ts` | ✅ 2026-12-17 | velký oblý kámen s modrým runovým pásem na kamenném kruhu |
| `visitable.well` | visitable | 49 | `visitables.ts` | ✅ 2026-12-17 | kamenná studna se stříškou na dvou sloupcích, modře svítící voda |
| `visitable.idol` | visitable | 38 | `visitables.ts` | ✅ 2026-12-17 | zlatá podsaditá soška na sloupu |
| `visitable.star-axis` | visitable | 61 | `visitables.ts` | ✅ 2026-12-17 | armilární sféra ze zlatých prstenců s hvězdou na sloupu |
| `visitable.shrine` | visitable | 88–90 (úroveň 1–3) | `visitables.ts` | ✅ 2026-12-17 | kruhový chrámek se sloupy a kupolí; kupole tašky / kov / zlato, koule modrá / červená / žlutá |
| `visitable.fountain` | visitable | 30, 31 | `visitables.ts` | ✅ 2026-12-17 | kruhová nádrž s vodou, sloup s miskou a zlatou koulí |
| `visitable.sign` | visitable | 91 | `visitables.ts` | ✅ 2026-12-17 | dřevěný sloupek se dvěma prkny |
| `visitable.corpse` | visitable | 22 | `visitables.ts` | ✅ 2026-12-17 | ležící kostra s cárem látky |
| `visitable.rally-flag` | visitable | 64 | `visitables.ts` | ✅ 2026-12-17 | vysoká žerď s velkou látkovou vlajkou, kameny u paty |
| `visitable.skull` | visitable | 151 | `visitables.ts` | ✅ 2026-12-17 | velká rohatá lebka napůl v zemi |
| `visitable.tree-of-knowledge` | visitable | 102 | `visitables.ts` | ✅ 2026-12-17 | široký starý strom se zlatými plody a kamenným kruhem |
| `visitable.camp` | visitable | 78 | `visitables.ts` | ✅ 2026-12-17 | dva stany a ohniště (tábor uprchlíků) |
| `landmark.bank` | landmark | 16, 84, 25 | `landmarks.ts` | ✅ 2026-12-17 | podle podtypu: kyklopí sklad (kamenná chýše mezi balvany), trpasličí pokladnice (sál v kopci), zahrada gryfů (skalní věž s hnízdem), skrýš skřetů (žhnoucí jáma v kruhu trnů), sklady medúz (zřícený chrám), banka nag (pavilon se stupňovitými střechami), úl vážek; krypta (mauzoleum s náhrobky), dračí utopie (skála se zříceninou) |
| `landmark.windmill` | landmark | 112 | `landmarks.ts` | ✅ 2026-12-17 | kuželová věž se čtyřmi lopatkami, které se otáčejí (`sail`, T58) |
| `landmark.water-wheel` | landmark | 109 | `landmarks.ts` | ✅ 2026-12-17 | mlýnice s vodním kolem v kamenném korytě, kolo se otáčí (`wheel`) |
| `landmark.witch-hut` | landmark | 113 | `landmarks.ts` | ✅ 2026-12-17 | křivá chýše se strmou doškovou střechou, komín, kotel nad ohněm |
| `landmark.scholar` | landmark | 81 | `landmarks.ts` | ✅ 2026-12-17 | postava v plášti s knihou u řečnického pultu |
| `landmark.survivor` | landmark | 86 | `landmarks.ts` | ✅ 2026-12-17 | mávající trosečník na voru se soudkem |
| `landmark.merc-camp` | landmark | 51 | `landmarks.ts` | ✅ 2026-12-17 | velký a malý stan, stojan s kopími, cvičná figurína, prapor |
| `landmark.key-tent` | landmark | 10 | `landmarks.ts` | ✅ 2026-12-17 | stan se zlatou obručí |
| `landmark.faerie-ring` | landmark | 28 | `landmarks.ts` | ✅ 2026-12-17 | kruh hub se zeleným kamínkem uprostřed |
| `landmark.tomb` | landmark | 108 | `landmarks.ts` | ✅ 2026-12-17 | mohyla porostlá mechem s kamenným vchodem a mečem |
| `landmark.sub-gate` | landmark | 103 | `landmarks.ts` | ✅ 2026-12-17 | skalní pahorek s temným vchodem v dřevěné výztuži; průchod `gate` |
| `landmark.monolith` | landmark | 43–45 | `landmarks.ts` | ✅ 2026-12-17 | kamenný oblouk se zářícím portálem (`portal`); hrdina stojí v oblouku |
| `landmark.garrison` | landmark | 33, 219 | `landmarks.ts` | ✅ 2026-12-17 | hradba s věžemi a bránou nad vstupem (vodorovná), svislá hradba s věží (219); vlajka vlastníka |
| `landmark.tower` | landmark | 23, 42, 47 | `landmarks.ts` | ✅ 2026-12-17 | Marlettova věž, maják s ohněm, škola magie (věž s modrou kupolí a síň) |
| `landmark.observatory` | landmark | 58 | `landmarks.ts` | ✅ 2026-12-17 | obří sekvoje s plošinou, budkou a žebříkem |
| `landmark.school` | landmark | 107, 106 | `landmarks.ts` | ✅ 2026-12-17 | škola války (síň s věží a cvičištěm), továrna na válečné stroje (dílna, komín, balista) |
| `landmark.temple` | landmark | 96 | `landmarks.ts` | ✅ 2026-12-17 | sloupový chrám na stupních se sedlovou střechou |
| `landmark.shipwreck` | landmark | 85, 24 | `landmarks.ts` | ✅ 2026-12-17 | převrácený trup, žebra, zlomený stěžeň s cárem plachty |
| `landmark.shipyard` | landmark | 87 | `landmarks.ts` | ✅ 2026-12-17 | dílna, rozestavěná loď na skluzu, molo; vlajka vlastníka |
| `landmark.boat` | landmark | 8 | `landmarks.ts` | ✅ 2026-12-17 | trup s plachtou na stěžni, plove na hladině (T66) |
| `landmark.whirlpool` | landmark | 111 | `landmarks.ts` | ✅ 2026-12-17 | tmavá nálevka a pěnové prstence na vodě (T66) |
| `landmark.altar` | landmark | 2 | `landmarks.ts` | ✅ 2026-12-17 | stupňovitý oltář s ohnivou mísou a dvěma pánvemi (T66) |
| `landmark.cover-darkness` | landmark | 15 | `landmarks.ts` | ✅ 2026-12-17 | kruh tmavých kamenů, sloup s černým mrakem (T66) |
| `landmark.den-thieves` | landmark | 97 | `landmarks.ts` | ✅ 2026-12-17 | skalní úkryt s tmavým vstupem (průchod `gate`), sudy a lucerna (T66) |
| `landmark.black-market` | landmark | 7 | `landmarks.ts` | ✅ 2026-12-17 | dva stánky pod tmavou látkou, bedny, lampa (T66) |
| `landmark.pillar-fire` | landmark | 60 | `landmarks.ts` | ✅ 2026-12-17 | kamenný sloup s hořící mísou (T66) |
| `landmark.prison` | landmark | 62 | `landmarks.ts` | ✅ 2026-12-17 | nízká kamenná věznice s mřížovaným oknem a cimbuřím (T66) |
| `landmark.trading-post` | landmark | 99, 221 | `landmarks.ts` | ✅ 2026-12-17 | dům obchodníka, stánek, bedny a váhy (T66) |
| `landmark.wagon` | landmark | 105 | `landmarks.ts` | ✅ 2026-12-17 | opuštěný vůz s koly, ojí na zemi, pytlem a bednami (T66) |
| `landmark.sand-pit` | landmark | 149 | `landmarks.ts` | ✅ 2026-12-17 | zapadlá písečná plocha s věncem kamenů (T66) |
| `landmark.freelancers-guild` | landmark | 213 | `landmarks.ts` | ✅ 2026-12-17 | dřevěná síň s vývěsním štítem, stojan se zbraněmi, prapor (T66) |
| `landmark.quest-guard` | landmark | 215 | `landmarks.ts` | ✅ 2026-12-17 | kamenná brána se zavřenou mříží a strážcem (T66) |
| `vegetation.reeds` | vegetation | HotA 139/28 | `vegetation.ts` | ✅ 2026-12-20 | trsy tenkých nakloněných stébel s hnědými palicemi orobince, pár suchých (T85) |
| `vegetation.carnivore` | vegetation | HotA 140/11, 139/20 | `vegetation.ts` | ✅ 2026-12-20 | zahnutý stonek z růžice listů, nahoře otevřená past ze dvou čelistí se zuby; na větší stopě 2–3 hlavy (T85) |
| `feature.fissure` | terrain-feature | HotA 139/29, 139/24, 139/26, 140/8; SoD 117, 154, 14 | `features.ts` | ✅ 2026-12-20 | `kind`: 0 praskliny (tmavá zubatá spára s nalámaným okrajem; od T90 hladký obrys spáry i lemu bez pilovitých zubů mřížky), 1 louže s blátivým lemem, 2 kaňon, 3 vápencové terasy s vodou, 4 dehtová tůň (T85) |
| `feature.ice` | terrain-feature | HotA 140/3, 140/14, 141/0 | `features.ts` | ✅ 2026-12-20 | `kind`: 0 opřené ledové kvádry, 1 ledovec (hřbet ledu se sněhem), 2 ledové kry; nový materiál `ice` (T85) |
| `visitable.fence` | visitable | HotA 139/16 | `visitables.ts` | ✅ 2026-12-20 | sloupky a dvě břevna podél delší strany, občas nakloněný sloupek nebo chybějící břevno (T85) |
| `visitable.cargo` | visitable | HotA 139/0–3, 139/5 | `visitables.ts` | ✅ 2026-12-20 | `kind`: 0 bedna, 1 hromádka beden, 2 pytle, 3 sudy s obručemi (jeden leží), 4 stočené lano (T85) |
| `visitable.critter` | visitable | HotA 139/6–9, 139/13 | `visitables.ts` | ✅ 2026-12-20 | `kind`: 0 žába, 1 žáby, 2 slepice, 3 kohout, 4 prase (T85) |
| `visitable.ruin` | visitable | HotA 139/11, 13–14, 17, 19, 21, 25, 27, 31, 140/13; SoD 63 | `visitables.ts` | ✅ 2026-12-20 | `kind`: 0 zlomené sloupy, 1 stéla, 2 stupňovitá pyramida, 3 kamenný most s dřevěnou mostovkou, 4 vodopád přes skály, 5 přírodní skalní oblouk, 6 hromada sutin (T85) |
| `visitable.buoy` | visitable | 11 | `visitables.ts` | ✅ 2026-12-20 | červený plovák s bílým pásem a světlem na tyčce (`float`, T85) |
| `landmark.warehouse` | landmark | HotA 142 (surovina = podtyp) | `landmarks.ts` | ✅ 2026-12-20 | roubený sklad na kamenné podezdívce s širokými vraty, bedny a hromada suroviny před ním (T85) |
| `landmark.colosseum` | landmark | HotA 144/2 | `landmarks.ts` | ✅ 2026-12-20 | oválný amfiteátr z pískovce, dvě patra tmavých oblouků, jedna strana zřícená se sutinami, vstup na jihu, uvnitř písečná aréna a krystal na oltáři (T90) |
| `landmark.junkman` | landmark | HotA 144/7 | `landmarks.ts` | ✅ 2026-12-20 | záplatovaná prkenná bouda s pultovou střechou, před ní hromada haraburdí (sudy, kolo, plech, hrnec, bedny) a lucerna na křivé tyči (T90) |
| `landmark.gazebo` | landmark | HoMM2 305 | `landmarks.ts` | ✅ 2026-12-20 (pro začátek, méně detailní) | osmiboký bílý altán se zábradlím, červená špičatá střecha se zlatou makovicí, záhony květin kolem (T99, sprite `OBJNMULT.ICN` 62) |
| `landmark.graveyard` | landmark | HoMM2 304 | `landmarks.ts` | ✅ 2026-12-20 (pro začátek, méně detailní) | kamenná zeď s železným plotem a branou na jihu, náhrobky a kříže v řadách, dva suché stromy vzadu (T99, `OBJNMUL2.ICN` 208) |
| `landmark.witch-doctor` | landmark | HoMM2 306 | `landmarks.ts` | ✅ 2026-12-20 (pro začátek, méně detailní) | kulatá hliněná chýše na kůlech s vysokou doškovou střechou a žebříkem ke dveřím (T99, `OBJNMULT.ICN` 69) |
| `landmark.standing-stones` | landmark | HoMM2 307 | `landmarks.ts` | ✅ 2026-12-20 (pro začátek, méně detailní) | kruh vztyčených kamenů s překlady (T99, `OBJNMULT.ICN` 84) |
| `landmark.sphinx` | landmark | HoMM2 300 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | ležící lví tělo s lidskou hlavou a zlatou čelenkou z pískovce na písečném podstavci, vchod pod hrudí (T99, `OBJNDSRT.ICN` 87) |
| `landmark.manor` | landmark | HoMM2 301 (Xanadu) | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | šedé kamenné sídlo s červenou střechou, tři kulaté věže s kuželovými střechami, zahrada s keři a cypřiši (T99, `OBJNSWMP.ICN` 81) |
| `landmark.oracle` | landmark | HoMM2 302 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | vysoké špičaté skály kolem jezírka, květiny na břehu (T99, `OBJNGRA2.ICN` 125) |
| `landmark.daemon-cave` | landmark | HoMM2 303 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | skalní kopec jako hlava netvora: obočí, žhnoucí oči, tlama s tesáky jako vchod; `kind` 1 = poušť (hnědý kámen) (T99, `OBJNLAVA.ICN` 115, `OBJNDSRT.ICN` 117) |
| `landmark.alchemist-tower` | landmark | HoMM2 308:1 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | štíhlá dřevěná věž s balkonem, doškovým kuželem a komínem, sud u paty (T99, `X_LOC1.ICN` 3) |
| `landmark.stables` | landmark | HoMM2 308:3 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | dlouhá dřevěná stáj s tmavou střechou, otevřené boxy, hlava koně, ohrada, kupka sena (T99, `X_LOC2.ICN` 4) |
| `landmark.sea-rock` | landmark | HoMM2 308:4, 308:5 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | skalní ostrůvek s mořskou pannou (`kind` 0) nebo dvěma sirénami (`kind` 1) (T99, `X_LOC2.ICN` 37, 101) |
| `landmark.magi-eye` | landmark | HoMM2 308:7 | `landmarks.ts` | ✅ 2026-12-20 (symbolicky; finální model z 3D programu později) | kruh kamenů s fialovým zářícím okem (T99, `X_LOC3.ICN` 50); chýše mágů 308:6 = `landmark.witch-doctor` `kind` 1 (na kořenech), aréna 308:2 = `landmark.colosseum` |
| `visitable.watering-place` | visitable | HotA 144/3 | `visitables.ts` | ✅ 2026-12-20 | blátivé jezírko s rákosím, dlouhé dřevěné koryto s vodou na kozách a vědro (T90) |

## Interiéry

Modely budov v interiéru města (M8, `src/render/interior/factions/`). Klíč `interior.<frakce>.<id budovy>` — id podle
`src/model/townbuildings.ts`; galerie `/gallery.html?mode=interior&faction=N` ukazuje stav u každé budovy.

| Budova | Frakce | Název | Soubor | Stav | Poznámka |
|---|---|---|---|---|---|
| `interior.1.0` | Bašta | mage guild 1 | `rampart.ts` | ✅ 2026-12-20 | pagoda s 1–5 patry podle stupně (0–4) |
| `interior.1.5` | Bašta | tavern | `rampart.ts` | ✅ 2026-12-20 | dům na kůlech s verandou, sudy, komín |
| `interior.1.7` | Bašta | fort | `rampart.ts` | ✅ 2026-12-20 | hradby a věže podle opevnění (7–9), brána na jihu |
| `interior.1.10` | Bašta | village hall | `rampart.ts` | ✅ 2026-12-20 | síň 1–4 podle stupně (10–13): víc křídel, vyšší střecha, zlaté hroty |
| `interior.1.14` | Bašta | marketplace | `rampart.ts` | ✅ 2026-12-20 | dvojice tržních stánků s plachtami, bedny |
| `interior.1.15` | Bašta | resource silo | `rampart.ts` | ✅ 2026-12-20 | sýpka na kůlech + krystaly |
| `interior.1.16` | Bašta | blacksmith | `rampart.ts` | ✅ 2026-12-20 | kovárna na kůlech, kovadlina |
| `interior.1.17` | Bašta | mystic pond | `rampart.ts` | ✅ 2026-12-20 | jezírko se skalkou, vodopádem a stromem |
| `interior.1.18` | Bašta | miners guild | `rampart.ts` | ✅ 2026-12-20 | vchod do štoly v kopci (19 = vylepšený) |
| `interior.1.21` | Bašta | fountain of fortune | `rampart.ts` | ✅ 2026-12-20 | kašna s kamenem a vodou |
| `interior.1.22` | Bašta | treasury | `rampart.ts` | ✅ 2026-12-20 | pokladnice se zlatou kupolí |
| `interior.1.24` | Bašta | dendroid saplings | `rampart.ts` | ✅ 2026-12-20 | sad mladých stromků s plotem (25 = vylepšený) |
| `interior.1.26` | Bašta | grail | `rampart.ts` | ✅ 2026-12-20 | Strážný duch: totem se zlatými křídly |
| `interior.1.30` | Bašta | centaur stables | `rampart.ts` | ✅ 2026-12-20 | stáj s ohradou (37 = vylepšená) |
| `interior.1.31` | Bašta | dwarf cottage | `rampart.ts` | ✅ 2026-12-20 | nízká chalupa v kopci (38) |
| `interior.1.32` | Bašta | homestead | `rampart.ts` | ✅ 2026-12-20 | dům na kůlech u stromů (39) |
| `interior.1.33` | Bašta | enchanted spring | `rampart.ts` | ✅ 2026-12-20 | skála s vodopádem a jezírkem (40) |
| `interior.1.34` | Bašta | dendroid arches | `rampart.ts` | ✅ 2026-12-20 | oblouk ze dvou stromů (41) |
| `interior.1.35` | Bašta | unicorn glade | `rampart.ts` | ✅ 2026-12-20 | altán na mýtině (42 zlatá střecha) |
| `interior.1.36` | Bašta | dragon cliffs | `rampart.ts` | ✅ 2026-12-20 | rudé skalní věže s plošinami (43) |
| `interior.0.0` | Hrad | mage guild 1 | `castle.ts` | 👀 2026-12-20 | kulatá věž, patro na stupeň (0–3), modrá kuželová střecha |
| `interior.0.5` | Hrad | tavern | `castle.ts` | 👀 2026-12-20 | hrázděný hostinec s červenými taškami, vývěsní štít, sudy |
| `interior.0.6` | Hrad | shipyard | `castle.ts` | 👀 2026-12-20 | sdílený model `shared.ts`: loděnice z mapy u vodní nádrže (všechny frakce s loděnicí) |
| `interior.0.10` | Hrad | village hall | `castle.ts` | 👀 2026-12-20 | rychta (hrázděný dům) → radnice s věží → magistrát se 2 věžemi → kapitol se zlatou kupolí (10–13) |
| `interior.0.14` | Hrad | marketplace | `castle.ts` | 👀 2026-12-20 | stánky kolem studny |
| `interior.0.15` | Hrad | resource silo | `castle.ts` | 👀 2026-12-20 | kulatá kamenná sýpka, dřevo a ruda |
| `interior.0.16` | Hrad | blacksmith | `castle.ts` | 👀 2026-12-20 | kamenná kovárna s komínem, kovadlina, zbraně |
| `interior.0.17` | Hrad | lighthouse | `castle.ts` | 👀 2026-12-20 | bílá věž na skále u vody s ohněm |
| `interior.0.18` | Hrad | griffin bastion | `castle.ts` | 👀 2026-12-20 | bašta s cimbuřím a hnízdem (19 = věž s druhým hnízdem) |
| `interior.0.20` | Hrad | ship | `castle.ts` | 👀 2026-12-20 | sdílený model `shared.ts`: loď z mapy na vodě |
| `interior.0.21` | Hrad | stables | `castle.ts` | 👀 2026-12-20 | dlouhá stáj s ohradou a senem |
| `interior.0.22` | Hrad | brotherhood of the sword | `castle.ts` | 👀 2026-12-20 | kamenná síň s cimbuřím, velký meč před vchodem, korouhve |
| `interior.0.26` | Hrad | grail | `castle.ts` | 👀 2026-12-20 | Kolos: obří rytíř se zlatým mečem na podstavci |
| `interior.0.30` | Hrad | guardhouse | `castle.ts` | 👀 2026-12-20 | strážnice s cimbuřím a halapartnami (37 + věž) |
| `interior.0.31` | Hrad | archers tower | `castle.ts` | 👀 2026-12-20 | štíhlá věž s ochozem (38 = dvě věže s mostem) |
| `interior.0.32` | Hrad | griffin tower | `castle.ts` | 👀 2026-12-20 | vysoká věž s hnízdem (39 vyšší, zlatý prstenec) |
| `interior.0.33` | Hrad | barracks | `castle.ts` | 👀 2026-12-20 | dlouhá kasárna se štíty (40 + věž a figuríny) |
| `interior.0.34` | Hrad | monastery | `castle.ts` | 👀 2026-12-20 | kostel se zvonicí (41 + zlatá kupole) |
| `interior.0.35` | Hrad | training grounds | `castle.ts` | 👀 2026-12-20 | kolbiště s bariérou, stany, tribuna (42 krytá) |
| `interior.0.36` | Hrad | portal of glory | `castle.ts` | 👀 2026-12-20 | zlatý oblouk se zářící branou (43 + křídla a svatozář) |
| `interior.2.0` | Věž | mage guild 1 | `tower.ts` | 👀 2026-12-20 | bílá věž, patro se zlatým prstencem na stupeň (0–4), cibulová kopule, modrý drahokam |
| `interior.2.5` | Věž | tavern | `tower.ts` | 👀 2026-12-20 | mramorový dům, zlatý štít |
| `interior.2.10` | Věž | village hall | `tower.ts` | 👀 2026-12-20 | mramorová síň se zlatou kupolí, s každým stupněm věže s cibulemi (10–13) |
| `interior.2.14` | Věž | marketplace | `tower.ts` | 👀 2026-12-20 | mramorové podloubí s kupolí, stánky |
| `interior.2.15` | Věž | resource silo | `tower.ts` | 👀 2026-12-20 | kulatá mramorová věž s drahokamy |
| `interior.2.16` | Věž | blacksmith | `tower.ts` | 👀 2026-12-20 | mramorová kovárna, komín se zlatou kupolkou |
| `interior.2.17` | Věž | artifact merchants | `tower.ts` | 👀 2026-12-20 | kupolový obchod, artefakty na podstavcích |
| `interior.2.18` | Věž | sculptor's wings | `tower.ts` | 👀 2026-12-20 | sochařská dílna s chrliči na podstavcích (19 víc chrličů) |
| `interior.2.21` | Věž | lookout tower | `tower.ts` | 👀 2026-12-20 | velmi vysoká štíhlá věž s vyhlídkou a dalekohledem |
| `interior.2.22` | Věž | library | `tower.ts` | 👀 2026-12-20 | sloupová síň se zlatou kupolí |
| `interior.2.23` | Věž | wall of knowledge | `tower.ts` | 👀 2026-12-20 | zeď s cimbuřím a modrými deskami s glyfy |
| `interior.2.26` | Věž | grail | `tower.ts` | 👀 2026-12-20 | Nebeská loď: loď z mapy nad věží, mraky |
| `interior.2.30` | Věž | workshop | `tower.ts` | 👀 2026-12-20 | kamenná dílna s ozubeným kolem a komínem (37 + zlaté kolo) |
| `interior.2.31` | Věž | parapet | `tower.ts` | 👀 2026-12-20 | hradba s chrliči (38 + věž) |
| `interior.2.32` | Věž | golem factory | `tower.ts` | 👀 2026-12-20 | dílna s komíny, kolem a železným golemem (39 zlatý golem) |
| `interior.2.33` | Věž | mage tower | `tower.ts` | 👀 2026-12-20 | vysoká věž se zlatou cibulí a koulí (40 + menší věž) |
| `interior.2.34` | Věž | altar of wishes | `tower.ts` | 👀 2026-12-20 | mramorový oltář se zlatou lampou a modrým plamenem (41 + kupole na sloupech) |
| `interior.2.35` | Věž | golden pavilion | `tower.ts` | 👀 2026-12-20 | otevřený pavilon se zlatou střechou nad bazénem (42 druhé patro) |
| `interior.2.36` | Věž | cloud temple | `tower.ts` | 👀 2026-12-20 | kupolový chrám na mracích na štíhlém sloupu (43 vyšší) |
| `interior.3.0` | Peklo | mage guild 1 | `inferno.ts` | 👀 2026-12-20 | černá šestiboká věž, patro s ohnivým oknem na stupeň (0–4), hořící koule |
| `interior.3.5` | Peklo | tavern | `inferno.ts` | 👀 2026-12-20 | rudá síň, komín s ohněm, žároviště |
| `interior.3.10` | Peklo | village hall | `inferno.ts` | 👀 2026-12-20 | rudá tvrz s rohatou věží, s každým stupněm další věže, kapitol žárovišti (10–13) |
| `interior.3.14` | Peklo | marketplace | `inferno.ts` | 👀 2026-12-20 | stánky, žárovišť |
| `interior.3.15` | Peklo | resource silo | `inferno.ts` | 👀 2026-12-20 | černá věž, baňky rtuti, hromada síry |
| `interior.3.16` | Peklo | blacksmith | `inferno.ts` | 👀 2026-12-20 | rudá kovárna s pecí a lávovým žlabem |
| `interior.3.18` | Peklo | birthing pools | `inferno.ts` | 👀 2026-12-20 | lávové jezírko s vejci (19 + druhé jezírko, žárovišť) |
| `interior.3.21` | Peklo | brimstone stormclouds | `inferno.ts` | 👀 2026-12-20 | černá skála pod mrakem, ze kterého prší oheň |
| `interior.3.22` | Peklo | castle gate | `inferno.ts` | 👀 2026-12-20 | brána s rudým portálem mezi rohatými věžemi |
| `interior.3.23` | Peklo | order of fire | `inferno.ts` | 👀 2026-12-20 | stupňovitá pyramida s ohnivou mísou |
| `interior.3.24` | Peklo | cages | `inferno.ts` | 👀 2026-12-20 | železné klece (25 tři klece) |
| `interior.3.26` | Peklo | grail | `inferno.ts` | 👀 2026-12-20 | Božstvo ohně: rohatý idol s hořícíma rukama nad lávou |
| `interior.3.30` | Peklo | imp crucible | `inferno.ts` | 👀 2026-12-20 | železný kotel nad ohněm (37 + druhý kotel a komín) |
| `interior.3.31` | Peklo | hall of sins | `inferno.ts` | 👀 2026-12-20 | rudá síň s ohnivými okny (38 + rohatá věž) |
| `interior.3.32` | Peklo | kennels | `inferno.ts` | 👀 2026-12-20 | nízké psince, kosti (39 + druhá psinec, žárovišť) |
| `interior.3.33` | Peklo | demon gate | `inferno.ts` | 👀 2026-12-20 | brána z rohatých pilířů s rudým portálem (40 + koruna hrotů) |
| `interior.3.34` | Peklo | hell hole | `inferno.ts` | 👀 2026-12-20 | hořící kráter v černé skále (41 + hroty kolem) |
| `interior.3.35` | Peklo | fire lake | `inferno.ts` | 👀 2026-12-20 | lávové jezero s ostrůvkem a ohnivým sloupem (42 + další sloupy) |
| `interior.3.36` | Peklo | forsaken palace | `inferno.ts` | 👀 2026-12-20 | černý palác z rohatých věží (43 vyšší s ohnivou korunou) |
| `interior.4.0` | Nekropole | mage guild 1 | `necropolis.ts` | 👀 2026-12-20 | černá hranolová věž, patro se zeleným oknem na stupeň (0–4), zelená koule |
| `interior.4.5` | Nekropole | tavern | `necropolis.ts` | 👀 2026-12-20 | tmavá gotická síň, lebka na štítu |
| `interior.4.6` | Nekropole | shipyard | `necropolis.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.4.10` | Nekropole | village hall | `necropolis.ts` | 👀 2026-12-20 | gotická síň s jehlanovou věží, s každým stupněm další věže, kapitol zelený prstenec (10–13) |
| `interior.4.14` | Nekropole | marketplace | `necropolis.ts` | 👀 2026-12-20 | tmavé stánky, lebky |
| `interior.4.15` | Nekropole | resource silo | `necropolis.ts` | 👀 2026-12-20 | tmavá krypta, ruda a dřevo |
| `interior.4.16` | Nekropole | blacksmith | `necropolis.ts` | 👀 2026-12-20 | černá kovárna se zeleným ohněm |
| `interior.4.17` | Nekropole | cover of darkness | `necropolis.ts` | 👀 2026-12-20 | černý obelisk vydechující temný mrak |
| `interior.4.18` | Nekropole | unearthed graves | `necropolis.ts` | 👀 2026-12-20 | rozkopané hroby s náhrobky (19 víc hrobů, plot) |
| `interior.4.20` | Nekropole | ship | `necropolis.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.4.21` | Nekropole | necromancy amplifier | `necropolis.ts` | 👀 2026-12-20 | kruh kostěných sloupů kolem zelené koule |
| `interior.4.22` | Nekropole | skeleton transformer | `necropolis.ts` | 👀 2026-12-20 | tmavá dílna s násypkou a kostmi |
| `interior.4.26` | Nekropole | grail | `necropolis.ts` | 👀 2026-12-20 | Vězení duší: klec z kostěných žeber se zelenými dušemi |
| `interior.4.30` | Nekropole | cursed temple | `necropolis.ts` | 👀 2026-12-20 | zřícený chrám s polámanými sloupy (37 + štít) |
| `interior.4.31` | Nekropole | graveyard | `necropolis.ts` | 👀 2026-12-20 | náhrobky, mrtvý strom, plot (38 + krypta) |
| `interior.4.32` | Nekropole | tomb of souls | `necropolis.ts` | 👀 2026-12-20 | hrobka v mohyle se zelenými dveřmi (39 + jehlanová věž) |
| `interior.4.33` | Nekropole | estate | `necropolis.ts` | 👀 2026-12-20 | temné panství se dvěma věžemi (40 + třetí věž a balkon) |
| `interior.4.34` | Nekropole | mausoleum | `necropolis.ts` | 👀 2026-12-20 | kupolové mauzoleum na stupních (41 + zelené urny) |
| `interior.4.35` | Nekropole | hall of darkness | `necropolis.ts` | 👀 2026-12-20 | gotická síň s cimbuřím a temným rytířem (42 + věž) |
| `interior.4.36` | Nekropole | dragon vault | `necropolis.ts` | 👀 2026-12-20 | černá skála s jeskyní, dračí lebka a žebra (43 + druhá skála) |
| `interior.5.0` | Kobka | mage guild 1 | `dungeon.ts` | 👀 2026-12-20 | tmavá věž, patro s fialovým oknem na stupeň (0–4), vznášející se krystal |
| `interior.5.5` | Kobka | tavern | `dungeon.ts` | 👀 2026-12-20 | tmavá síň, obří houba |
| `interior.5.10` | Kobka | village hall | `dungeon.ts` | 👀 2026-12-20 | síň vytesaná do skály, věže podle stupně, kapitol rudý krystal (10–13) |
| `interior.5.14` | Kobka | marketplace | `dungeon.ts` | 👀 2026-12-20 | stánky, houba |
| `interior.5.15` | Kobka | resource silo | `dungeon.ts` | 👀 2026-12-20 | jeskyně se sírou |
| `interior.5.16` | Kobka | blacksmith | `dungeon.ts` | 👀 2026-12-20 | výheň ve skalním výklenku |
| `interior.5.17` | Kobka | artifact merchants | `dungeon.ts` | 👀 2026-12-20 | tmavá věž s rudými drahokamy na podstavcích |
| `interior.5.18` | Kobka | mushroom rings | `dungeon.ts` | 👀 2026-12-20 | kruh obřích hub (19 dva kruhy) |
| `interior.5.21` | Kobka | mana vortex | `dungeon.ts` | 👀 2026-12-20 | fialové prstence víru nad kamennou nádrží |
| `interior.5.22` | Kobka | portal of summoning | `dungeon.ts` | 👀 2026-12-20 | skalní oblouk se zářícím portálem |
| `interior.5.23` | Kobka | battle scholar academy | `dungeon.ts` | 👀 2026-12-20 | síň s cimbuřím a stojanem zbraní |
| `interior.5.26` | Kobka | grail | `dungeon.ts` | 👀 2026-12-20 | Strážce země: kamenný obr vyrůstající ze skály |
| `interior.5.30` | Kobka | warren | `dungeon.ts` | 👀 2026-12-20 | nory v nízké skále (37 víc nor a chýše) |
| `interior.5.31` | Kobka | harpy loft | `dungeon.ts` | 👀 2026-12-20 | skalní věž s hnízdy na římsách (38 + druhá skála) |
| `interior.5.32` | Kobka | pillar of eyes | `dungeon.ts` | 👀 2026-12-20 | kamenný sloup s rudýma očima (39 + vznášející se oko) |
| `interior.5.33` | Kobka | chapel of stilled voices | `dungeon.ts` | 👀 2026-12-20 | tmavá kaple s kamennými sochami (40 + věž) |
| `interior.5.34` | Kobka | labyrinth | `dungeon.ts` | 👀 2026-12-20 | nízké zdi bludiště s rohatou branou (41 vyšší) |
| `interior.5.35` | Kobka | manticore lair | `dungeon.ts` | 👀 2026-12-20 | jeskyně ve skále, kosti (42 + druhá skála, rudá zář) |
| `interior.5.36` | Kobka | dragon cave | `dungeon.ts` | 👀 2026-12-20 | obří skála s jeskyní a rudou září (43 + druhý vrchol, zlato) |
| `interior.6.0` | Pevnost | mage guild 1 | `stronghold.ts` | 👀 2026-12-20 | věž z hrubého kamene, patro na stupeň (0–2), kožená střecha, lebka |
| `interior.6.5` | Pevnost | tavern | `stronghold.ts` | 👀 2026-12-20 | srubová krčma s doškovou střechou, sudy |
| `interior.6.10` | Pevnost | village hall | `stronghold.ts` | 👀 2026-12-20 | dlouhý srub s kly nad vchodem, chýše podle stupně, kapitol strážní věž a korouhve (10–13) |
| `interior.6.14` | Pevnost | marketplace | `stronghold.ts` | 👀 2026-12-20 | stánky s kůžemi |
| `interior.6.15` | Pevnost | resource silo | `stronghold.ts` | 👀 2026-12-20 | kulatá chýše, dřevo a ruda |
| `interior.6.16` | Pevnost | blacksmith | `stronghold.ts` | 👀 2026-12-20 | otevřená výheň pod koženou střechou |
| `interior.6.17` | Pevnost | escape tunnel | `stronghold.ts` | 👀 2026-12-20 | vchod do štoly v pískovcovém pahorku |
| `interior.6.18` | Pevnost | mess hall | `stronghold.ts` | 👀 2026-12-20 | dlouhý stůl, rožeň nad ohněm (19 dva stoly) |
| `interior.6.21` | Pevnost | freelancer's guild | `stronghold.ts` | 👀 2026-12-20 | srub se štíty a zbraněmi |
| `interior.6.22` | Pevnost | ballista yard | `stronghold.ts` | 👀 2026-12-20 | dílna a balista na kolech |
| `interior.6.23` | Pevnost | hall of valhalla | `stronghold.ts` | 👀 2026-12-20 | velký srub s rohy na štítech a ohnivými mísami |
| `interior.6.26` | Pevnost | grail | `stronghold.ts` | 👀 2026-12-20 | Pomník vojevůdců: kamenný válečník mezi totemy s lebkami |
| `interior.6.30` | Pevnost | goblin barracks | `stronghold.ts` | 👀 2026-12-20 | shluk malých chýší (37 + chýše a palisáda) |
| `interior.6.31` | Pevnost | wolf pen | `stronghold.ts` | 👀 2026-12-20 | palisáda s boudou a kostmi (38 + strážní posed) |
| `interior.6.32` | Pevnost | orc tower | `stronghold.ts` | 👀 2026-12-20 | vysoká srubová věž s ochozem (39 vyšší, kly) |
| `interior.6.33` | Pevnost | ogre fort | `stronghold.ts` | 👀 2026-12-20 | kamenná pevnůstka s palisádou (40 + palisáda a totem) |
| `interior.6.34` | Pevnost | cliff nest | `stronghold.ts` | 👀 2026-12-20 | pískovcová skála s obřím hnízdem (41 + druhé hnízdo) |
| `interior.6.35` | Pevnost | cyclops cave | `stronghold.ts` | 👀 2026-12-20 | skála s jeskyní a žhnoucím okem (42 + balvany) |
| `interior.6.36` | Pevnost | behemoth lair | `stronghold.ts` | 👀 2026-12-20 | obří jeskyně s kostmi (43 + druhý vrchol, kly) |
| `interior.7.0` | Tvrz | mage guild 1 | `fortress.ts` | 👀 2026-12-20 | věž z bláta a dřeva, patro na stupeň (0–2), zelená koule |
| `interior.7.5` | Tvrz | tavern | `fortress.ts` | 👀 2026-12-20 | dřevěná krčma na kůlech s verandou |
| `interior.7.6` | Tvrz | shipyard | `fortress.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.7.10` | Tvrz | village hall | `fortress.ts` | 👀 2026-12-20 | síň na kůlech nad tůní, další chýše podle stupně, kapitol patro a totemy (10–13) |
| `interior.7.14` | Tvrz | marketplace | `fortress.ts` | 👀 2026-12-20 | stánky, rákos |
| `interior.7.15` | Tvrz | resource silo | `fortress.ts` | 👀 2026-12-20 | sklad na kůlech, bláto |
| `interior.7.16` | Tvrz | blacksmith | `fortress.ts` | 👀 2026-12-20 | otevřená výheň na dřevěné plošině |
| `interior.7.17` | Tvrz | cage of warlords | `fortress.ts` | 👀 2026-12-20 | velká dřevěná klec na blátivém pahorku |
| `interior.7.18` | Tvrz | captain's quarters | `fortress.ts` | 👀 2026-12-20 | dům na kůlech nad tůní (19 + druhá chýše s lávkou) |
| `interior.7.20` | Tvrz | ship | `fortress.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.7.21` | Tvrz | blood obelisk | `fortress.ts` | 👀 2026-12-20 | rudý obelisk na stupních |
| `interior.7.22` | Tvrz | glyphs of fear | `fortress.ts` | 👀 2026-12-20 | kruh kamenů se zelenými glyfy |
| `interior.7.26` | Tvrz | grail | `fortress.ts` | 👀 2026-12-20 | Masožravá rostlina: obří stonek s ozubeným květem nad tůní |
| `interior.7.30` | Tvrz | gnoll hut | `fortress.ts` | 👀 2026-12-20 | hliněná chýše s doškovou střechou (37 + druhá) |
| `interior.7.31` | Tvrz | lizard den | `fortress.ts` | 👀 2026-12-20 | blátivý pahorek s norami u tůně (38 + posed na kůlech) |
| `interior.7.32` | Tvrz | serpent fly hive | `fortress.ts` | 👀 2026-12-20 | úly na kůlech (39 tři úly) |
| `interior.7.33` | Tvrz | basilisk pit | `fortress.ts` | 👀 2026-12-20 | jáma lemovaná kameny, zkamenělé postavy (40 + kámen s glyfy) |
| `interior.7.34` | Tvrz | gorgon lair | `fortress.ts` | 👀 2026-12-20 | kamenná síň v blátě s rohy (41 bronzové rohy, křídlo) |
| `interior.7.35` | Tvrz | wyvern nest | `fortress.ts` | 👀 2026-12-20 | mrtvý strom s obřím hnízdem (42 + skála s hnízdem) |
| `interior.7.36` | Tvrz | hydra pond | `fortress.ts` | 👀 2026-12-20 | tůň s ostrůvkem a rákosím (43 + hlavy hydry) |
| `interior.8.0` | Soutok | mage guild 1 | `conflux.ts` | 👀 2026-12-20 | bílá věž, patro s krystalovým oknem na stupeň (0–4), vznášející se krystal |
| `interior.8.5` | Soutok | tavern | `conflux.ts` | 👀 2026-12-20 | mramorová krčma |
| `interior.8.6` | Soutok | shipyard | `conflux.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.8.10` | Soutok | village hall | `conflux.ts` | 👀 2026-12-20 | mramorová síň s krystalovou střechou a věží, věže podle stupně, kapitol barevné krystaly (10–13) |
| `interior.8.14` | Soutok | marketplace | `conflux.ts` | 👀 2026-12-20 | stánky, vznášející se krystal |
| `interior.8.15` | Soutok | resource silo | `conflux.ts` | 👀 2026-12-20 | mramorová věž s krystalovou střechou, baňky rtuti |
| `interior.8.16` | Soutok | blacksmith | `conflux.ts` | 👀 2026-12-20 | mramorová kovárna |
| `interior.8.17` | Soutok | artifact merchants | `conflux.ts` | 👀 2026-12-20 | obchod s krystalovou kupolí |
| `interior.8.18` | Soutok | garden of life | `conflux.ts` | 👀 2026-12-20 | zahrada kvetoucích stromů kolem zeleného krystalu (19 víc stromů, jezírko) |
| `interior.8.20` | Soutok | ship | `conflux.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.8.21` | Soutok | magic university | `conflux.ts` | 👀 2026-12-20 | mramorová kolej se čtyřmi věžemi živlů |
| `interior.8.26` | Soutok | grail | `conflux.ts` | 👀 2026-12-20 | Polární záře: krystalová věž pod obloukem barevných pásů |
| `interior.8.30` | Soutok | magic lantern | `conflux.ts` | 👀 2026-12-20 | zářící lucerna na krystalovém stonku (37 dvě) |
| `interior.8.31` | Soutok | altar of air | `conflux.ts` | 👀 2026-12-20 | oltář s vírem a mrakem (38 vyšší vír) |
| `interior.8.32` | Soutok | altar of water | `conflux.ts` | 👀 2026-12-20 | oltář s vodním sloupem (39 + prstenec) |
| `interior.8.33` | Soutok | altar of fire | `conflux.ts` | 👀 2026-12-20 | oltář s plamenem (40 + plameny na sloupech) |
| `interior.8.34` | Soutok | altar of earth | `conflux.ts` | 👀 2026-12-20 | oltář s vznášejícími se kameny (41 + zelený krystal) |
| `interior.8.35` | Soutok | altar of thought | `conflux.ts` | 👀 2026-12-20 | oltář s fialovou koulí a krystaly (42 + prstenec) |
| `interior.8.36` | Soutok | pyre | `conflux.ts` | 👀 2026-12-20 | stupňovitý oltář s velkým plamenem (43 + ohnivá křídla) |
| `interior.9.0` | Přístav | mage guild 1 | `cove.ts` | 👀 2026-12-20 | pískovcová věž jako maják, patro na stupeň (0–3), modré světlo |
| `interior.9.5` | Přístav | tavern | `cove.ts` | 👀 2026-12-20 | hrázděná krčma s kormidlem a sudy |
| `interior.9.6` | Přístav | shipyard | `cove.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.9.10` | Přístav | village hall | `cove.ts` | 👀 2026-12-20 | přístavní úřad s červenými taškami, věž a křídlo podle stupně, kapitol strážní věž se stěžněm (10–13) |
| `interior.9.14` | Přístav | marketplace | `cove.ts` | 👀 2026-12-20 | stánky s plachtami, sudy |
| `interior.9.15` | Přístav | resource silo | `cove.ts` | 👀 2026-12-20 | skladiště s bednami |
| `interior.9.16` | Přístav | blacksmith | `cove.ts` | 👀 2026-12-20 | pískovcová kovárna, kotva |
| `interior.9.17` | Přístav | thieves' guild | `cove.ts` | 👀 2026-12-20 | úzký dům s tmavou střechou a lucernou |
| `interior.9.18` | Přístav | pub | `cove.ts` | 👀 2026-12-20 | hospoda se stoly pod plachtou (19 druhá plachta) |
| `interior.9.20` | Přístav | ship | `cove.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.9.21` | Přístav | grotto | `cove.ts` | 👀 2026-12-20 | mořská jeskyně ve skále s vodopádem |
| `interior.9.24` | Přístav | roost | `cove.ts` | 👀 2026-12-20 | stěžeň s košem (25 dva stěžně s lanem) |
| `interior.9.26` | Přístav | grail | `cove.ts` | 👀 2026-12-20 | Polárka: maják s modrou hvězdou |
| `interior.9.30` | Přístav | nymph waterfall | `cove.ts` | 👀 2026-12-20 | skála s vodopádem do jezírka s lekníny (37 + druhý) |
| `interior.9.31` | Přístav | shack | `cove.ts` | 👀 2026-12-20 | chatrč z prken (38 + přístřešek) |
| `interior.9.32` | Přístav | frigate | `cove.ts` | 👀 2026-12-20 | loď u mola (39 větší) |
| `interior.9.33` | Přístav | nest | `cove.ts` | 👀 2026-12-20 | hnízdo na skalní jehle u moře (40 + druhá jehla) |
| `interior.9.34` | Přístav | tower of the seas | `cove.ts` | 👀 2026-12-20 | štíhlá věž s modrou lucernou (41 + druhá věž) |
| `interior.9.35` | Přístav | nix fort | `cove.ts` | 👀 2026-12-20 | pevnůstka ve vodě s kupolemi jako mušle (42 + druhá kupole) |
| `interior.9.36` | Přístav | maelstrom | `cove.ts` | 👀 2026-12-20 | vír v kruhu skal (43 + skalní oblouk) |
| `interior.10.0` | Továrna | mage guild 1 | `factory.ts` | 👀 2026-12-20 | cihlová věž s kovovými obručemi, patro na stupeň (0–4), teslova cívka |
| `interior.10.5` | Továrna | tavern | `factory.ts` | 👀 2026-12-20 | dřevěný saloon s plechovou střechou a verandou |
| `interior.10.10` | Továrna | village hall | `factory.ts` | 👀 2026-12-20 | cihlová radnice s hodinami, komín na stupeň, křídlo, kapitol zlaté ozubené kolo (10–13) |
| `interior.10.14` | Továrna | marketplace | `factory.ts` | 👀 2026-12-20 | stánky, ozubené kolo |
| `interior.10.15` | Továrna | resource silo | `factory.ts` | 👀 2026-12-20 | rezavá nádrž na nohách |
| `interior.10.16` | Továrna | blacksmith | `factory.ts` | 👀 2026-12-20 | cihlová kovárna s komínem a bucharem |
| `interior.10.17` | Továrna | artifact merchants | `factory.ts` | 👀 2026-12-20 | obchod se skleněnou kupolí v železné kostře |
| `interior.10.18` | Továrna | pen | `factory.ts` | 👀 2026-12-20 | ohrada se žlabem (19 + stodola) |
| `interior.10.21` | Továrna | bank | `factory.ts` | 👀 2026-12-20 | cihlová banka se sloupy, štítem a trezorovými dveřmi |
| `interior.10.22` | Továrna | mana generator | `factory.ts` | 👀 2026-12-20 | dynamo s cívkami a modrým jádrem |
| `interior.10.26` | Továrna | grail | `factory.ts` | 👀 2026-12-20 | Hromosvod: železná příhradová věž s modrou jiskrou |
| `interior.10.30` | Továrna | halfling adobe | `factory.ts` | 👀 2026-12-20 | hliněná chýše (37 + druhá a žebřík) |
| `interior.10.31` | Továrna | foundry | `factory.ts` | 👀 2026-12-20 | cihlová slévárna s komínem a kolem (38 + jeřáb) |
| `interior.10.32` | Továrna | ranch | `factory.ts` | 👀 2026-12-20 | ranč s ohradou (39 + vodárenská věž) |
| `interior.10.33` | Továrna | manufactory | `factory.ts` | 👀 2026-12-20 | tovární hala s pilovitou střechou a komíny (40 + potrubní most) |
| `interior.10.34` | Továrna | catacombs | `factory.ts` | 👀 2026-12-20 | pískovcový vchod dolů mezi pilíři (41 + oblouk) |
| `interior.10.35` | Továrna | watchtower | `factory.ts` | 👀 2026-12-20 | dřevěná strážní věž se střechou (42 na cihlové základně s cimbuřím) |
| `interior.10.36` | Továrna | serpentarium | `factory.ts` | 👀 2026-12-20 | stupňovitý chrám se zlatým hadem (43 + pernatá křídla) |
| `interior.11.0` | Bulwark | mage guild 1 | `bulwark.ts` | 👀 2026-12-20 | roubená věž z pater s doškovými stříškami (0–3), modré runy |
| `interior.11.5` | Bulwark | tavern | `bulwark.ts` | 👀 2026-12-20 | srub s drnovou střechou a sněhem na hřebeni |
| `interior.11.6` | Bulwark | shipyard | `bulwark.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.11.10` | Bulwark | village hall | `bulwark.ts` | 👀 2026-12-20 | dlouhý dům s drnovou střechou, další domy podle stupně, kapitol patro na kůlech a korouhve (10–13) |
| `interior.11.14` | Bulwark | marketplace | `bulwark.ts` | 👀 2026-12-20 | stánky s kůžemi |
| `interior.11.15` | Bulwark | resource silo | `bulwark.ts` | 👀 2026-12-20 | sýpka na kůlech, ruda |
| `interior.11.16` | Bulwark | blacksmith | `bulwark.ts` | 👀 2026-12-20 | srubová kovárna |
| `interior.11.17` | Bulwark | fair | `bulwark.ts` | 👀 2026-12-20 | barevné stany a májka |
| `interior.11.18` | Bulwark | hay bins | `bulwark.ts` | 👀 2026-12-20 | kupky sena a sušák (19 + stodola) |
| `interior.11.20` | Bulwark | ship | `bulwark.ts` | 👀 2026-12-20 | sdílený model `shared.ts` |
| `interior.11.21` | Bulwark | sieidi of the runes | `bulwark.ts` | 👀 2026-12-20 | posvátný kámen s runovými kameny kolem |
| `interior.11.22` | Bulwark | altar of the runes | `bulwark.ts` | 👀 2026-12-20 | kamenný oltář s runami pod přístřeškem |
| `interior.11.26` | Bulwark | grail | `bulwark.ts` | 👀 2026-12-20 | Duchové předků: kruh totemů kolem modrého plamene |
| `interior.11.30` | Bulwark | colliery | `bulwark.ts` | 👀 2026-12-20 | vchod do dolu v zasněženém pahorku, uhlí (37 + těžní věž) |
| `interior.11.31` | Bulwark | frigid spur | `bulwark.ts` | 👀 2026-12-20 | skalní ostroh se sněhem a vyhlídkou (38 + rampouchy) |
| `interior.11.32` | Bulwark | hall of the bold | `bulwark.ts` | 👀 2026-12-20 | dlouhý dům se štíty (39 + strážní věž) |
| `interior.11.33` | Bulwark | mountain embassy | `bulwark.ts` | 👀 2026-12-20 | kamenná síň s velkou branou (40 + dlouhý dům) |
| `interior.11.34` | Bulwark | shaman fane | `bulwark.ts` | 👀 2026-12-20 | kožený stan, runové kameny, buben (41 větší stan, oheň) |
| `interior.11.35` | Bulwark | mammoth stalls | `bulwark.ts` | 👀 2026-12-20 | dlouhá stáj s ohradou a kly (42 + druhá stáj) |
| `interior.11.36` | Bulwark | frosthome | `bulwark.ts` | 👀 2026-12-20 | dlouhý dům pod zasněženou skálou (43 + druhá skála, led) |

## Materiály

Klíč `MaterialKey` → sdílený `MeshStandardMaterial` s procedurální tileable texturou (`textures.ts`, 256 px, generuje se líně)
a triplanárním mapováním v lokálním prostoru modelu (`materials.ts`, T34) — generátory nepotřebují UV. Všechny materiály jsou
vidět v galerii (`/gallery`, režim Materiály).

| Klíč | Textura | Poznámka |
|---|---|---|
| `stone`, `stone-dark`, `sand-stone` | kámen, tmavý kámen, pískovec s vrstvami | flat shading |
| `lava-rock` | tmavá skála se žhavými body | lehce emisivní |
| `bark`, `wood` | kůra s rýhami, prkna s letokruhy | |
| `leaves`, `needles`, `leaves-dead` | listí v chomáčích, jehličí, suché listí | |
| `leaves-autumn`, `needles-snow` | podzimní listí (oranžová, žlutá, zelená), jehličí se sněhem | T37 |
| `snow`, `moss` | sníh, mech s kamením | plochější stěny skal (T36) |
| `petals`, `mushroom`, `soil` | pestré květy na zelené, hnědé klobouky s tečkami, hlína s kamínky | T38 |
| `gem-red`, `gem-green`, `gem-blue`, `gem-yellow` | sdílená neutrální textura fazet, barva z materiálu | T39 |
| `sulfur`, `fire` | zrnitá síra; oheň (bez textury, svítí) | T39 |
| `plaster`, `roof-tiles` | omítka s prasklinami, řady tašek | |
| `metal`, `gold`, `crystal` | broušený kov, zlato, fazetky | metalness ~0,5 do M4 (bez env mapy) |
| `placeholder` | — | jen barva, tónovaná podle kategorie |

## Externí assety

Každý GLB, který se commitne do `public/models/`, musí mít řádek v tabulce níže (a stejné údaje v `manifest.json`).
Celkem 0,67 MB z rozpočtu 20 MB (stav 2026-12-17, T45).

| Soubor | Klíč | Nástroj / zdroj | Licence | Autor | Datum |
|---|---|---|---|---|---|
| `public/models/hero-might.glb` (0,36 MB, ~5,5 k △) | `hero.might` | Meshy 6 Lite (free), text→3D, prompt níže; zmenšeno, meshopt | CC BY 4.0 | Meshy (vygenerováno) | 2026-12-16 |
| `public/models/hero-magic.glb` (0,31 MB, ~5,1 k △) | `hero.magic` | Meshy 6 Lite (free), text→3D, mág v modré róbě; zmenšeno, meshopt | CC BY 4.0 | Meshy (vygenerováno) | 2026-12-16 |
| `public/models/pegasus-spring.glb` (0,7 MB, ~20,7 k △) | `interior.1.33` (Kouzelný pramen, i 40) | Meshy 6 Lite (free), image→3D podle vlastní kresby `local/out/meshy/pegasus-spring.png`; zmenšeno, meshopt, `sink` 0,1 | CC BY 4.0 | Meshy (vygenerováno) | 2026-12-21 |

## Bytosti z GLB (T41)

Rozhodnutí 2026-12-16 (ROADMAP): bytosti (hrdina na koni, příšery) se zkouší z externího **AI nástroje text→3D**.
Procedurální `creatures.ts` zůstává jako záloha — kde GLB chybí, kreslí se procedurální model.

**Kde soubory leží**

- Vývoj a zkoušení: `local/models/` (ignorováno gitem) + `local/models/manifest.json`. Aplikace i galerie je načtou
  s parametrem `?models=/local/models/`, např. `/?look=3d&models=/local/models/` nebo
  `/gallery.html?g=creature.hero&models=/local/models/` (galerie ukáže GLB vlevo od procedurálního modelu).
- Nasazení: `public/models/` (servíruje se jako `/models/`, výchozí cesta; od 2026-12-16 oba hrdinové). Commitovat **jen s ověřenou licencí**
  a zápisem do tabulky výše; rozpočet všech binárních assetů ≤ 20 MB (ROADMAP).

**Manifest** (`manifest.json` vedle souborů):

```json
{
  "hero.might":  { "file": "hero-might.glb", "height": 1.5, "yaw": 0, "source": "Meshy, prompt …", "license": "…", "author": "…", "date": "2026-12-16" },
  "hero.magic":  { "file": "hero-magic.glb" },
  "creature.26": { "file": "green-dragon.glb", "height": 1.3 }
}
```

- Klíče: `hero.might` (sudé třídy: rytíř, hraničář…), `hero.magic` (liché: klerik, druid…), `creature.<id>` — id bytosti
  podle VCMI (seznam se jmény je v galerii v rozbalovacím seznamu `creature`, `src/gallery/choices.ts`).
  Náhodné příšery (71–75, 162–164) zatím zůstávají procedurální.
- Libovolný objekt: `object.<třída>:<podtyp>` nebo `object.<třída>` (např. `object.57` monolit); model se vejde do
  půdorysu objektu a výchozí výška je výška z katalogu.
- **Budovy v interiéru města (M8)**: `interior.<frakce>.<id>`, frakce 0–11 a id budovy podle VCMI (je v galerii
  u budovy, `/gallery.html?mode=interior&faction=N`). Když klíč chybí, zkusí se stejná rodina o stupeň níž (vylepšené
  obydlí 37–43 → základ 30–36, 19 → 18, 25 → 24, kapitol → … → rychta, cech 5 → … → 1), jinak procedurální model.
  Model se vejde do slotu budovy (šířka, hloubka, výška slotu = výchozí výška), natočí se čelem k náměstí (`yaw` jako
  u bytostí, čelo modelu ke +Z) a vrhá stíny. Galerie ukáže GLB vlevo od procedurálního modelu, náměstí 360° ho postaví
  na místo (`&models=/local/models/`). Postup pro Meshy: jedna budova na jeden model, prompt „single building, isolated,
  no ground plane, stylized fantasy, <popis>“, po generování **otexturovat** (Texture), stáhnout GLB, zmenšit
  (`gltfpack -cc -si 0.1`, cíl ≤ 15 k △ a textura 1024 px) a zapsat do manifestu. Diorama s hliněným okrajem
  podstavy: v manifestu `"sink": 0.1` (část výšky modelu zapuštěná pod zem).
  **Ověřeno 2026-12-21** na Kouzelném prameni (`interior.1.33`): Meshy image-to-3D podle kresby
  `local/out/meshy/pegasus-spring.png` dalo 617 k △ a 32 MB; `gltf-transform weld` → `simplify --ratio 0.03 --error 0.01`
  → `resize 1024` → bez normal a metallicRoughness textury (roughness 0,85, metal 0) → meshopt = 20,7 k △, 0,7 MB.
  Kvantované pozice z meshopt se při načtení převádějí na float (`dequantize` v `glb.ts`), jinak se ořízly na ±1.
- **HoMM2 (T100)** — v mapě nebo savu HoMM2 se nejdřív zkouší klíče HoMM2, pak teprve sdílené z HoMM3 (`glbCandidates`
  v `glb.ts`): `h2.hero.<rasa>` (0 rytíř, 1 barbar, 2 čarodějka, 3 černokněžník, 4 kouzelník, 5 nekromant),
  `h2.creature.<id>` (id bytosti HoMM2 1–66 podle fheroes2, pořadí jmen v `H2_MONSTER_NAMES` v `mp2objects.ts`),
  `h2.town.<rasa>`, `h2.object.<třída>[:<podtyp>]` (třídy jen HoMM2 300–308, Price of Loyalty `308:1`–`308:7`, viz tabulka
  generátorů). Bez záznamu zůstane převzatý model HoMM3 (`creature.<id dvojníka>`, `hero.might/magic`) nebo procedurální.
  Ověřeno 2026-12-20 testovacím manifestem v `local/models-t100/` (`h2.creature.60`, `h2.object.305`).
- `height` cílová výška v dlaždicích (výchozí hrdina 1,5, bytost 1,2); model se zmenší, aby se vešel na 1 dlaždici.
- `yaw` otočení (radiány), aby model koukal na **+Z (jih)**; ve scéně se pak natáčí k divákovi (hrdina bokem).
- Materiál, jehož jméno obsahuje `owner` (nebo `ownerMaterial`), dostane **barvu vlastníka** — pojmenuj tak plášť,
  čabraku nebo korouhev.
- Model s jednou zapečenou texturou (AI text→3D, např. Meshy): `"ownerHue": 220` (stupně, volitelně `ownerHueRange`,
  výchozí 25) přebarví plochy textury v tomto odstínu na barvu vlastníka, jas zůstane (`recolourHue` v `glb.ts`).
  Odstín změř histogramem textury; vygenerovat model s výrazně barevnou čabrakou/pláštěm (modrá), ať se odliší od zbroje a zlata.

**Ověřený postup (2026-12-16, Meshy free):** bezplatný tarif stáhne GLB jen z modelu **Meshy 6 Lite** (10 stažení
měsíčně), licence výstupů **CC BY 4.0** (uvést Meshy). Surový GLB (~158 k △, 13 MB, textury 2048 px base/normal/MR) do
`local/models/raw/`, pak: `gltf-transform weld` → `simplify --ratio 0.035 --error 0.01` → odebrat normal a metallicRoughness
texturu (roughness 0,85, metal 0) → base color JPEG 1024 px → meshopt. Výsledek ~5,5 k △, 0,36 MB.

**Požadavky na model**

- Jeden objekt, stojící póza, chodidla / kopyta na zemi; pozadí a podstavec odstranit.
- Hrdina: ≤ 5 000 trojúhelníků, bytost ≤ 5 000 (rozpočet `creature`); v nástroji zvolit low-poly / remesh.
- Textura base color ≤ 1024 px (PNG/JPEG/WebP uvnitř GLB). Komprese geometrie **meshopt** (`gltfpack -i in.glb -o out.glb -cc`),
  Draco ani KTX2 zatím nepodporujeme. Cíl ≤ 1 MB na soubor.
- Prompt vlastními slovy, obecná fantasy bytost (např. „low-poly stylized green dragon, standing, four legs, wings
  folded, hand-painted texture“); **žádné sprity ani snímky ze hry jako vstup**.
- Před commitem zkontrolovat licenční podmínky nástroje pro použitý tarif (některé bezplatné tarify vyžadují uvedení
  autora nebo dělají výstupy veřejnými) a zapsat je do manifestu i tabulky výše.

**Technika:** `src/render/models/glb.ts` (`GlbLibrary`: manifest, GLTFLoader + meshopt v samostatném chunku,
normalizace, cache), napojení ve `scene/layers3d.ts` (hrdinové, příšery třídy 54) a v galerii.
