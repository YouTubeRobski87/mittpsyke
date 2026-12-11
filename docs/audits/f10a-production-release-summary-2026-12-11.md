# F10A – produktionsrelease avslutad

11 december 2026. F10A är genomförd och AI-chatten är återöppnad. Protokoll 2 är aktivt i produktion på revision `e2f43b21795c534c830ef579fd68b438258ef1d1`. Kodändringarna levererades via PR #206 och #207. Denna sammanfattning innehåller inga känsliga driftuppgifter, autentiseringsuppgifter eller användardata; den detaljerade driftjournalen förvaras lokalt utanför Git.

## Genomförande

- Historikskrivningar flyttades till den avsedda servervägen. Äldre direkta klientskrivningar nekas av databasens behörigheter efter migrationen.
- Protokoll 2 använder en separat skrivrevision för vanliga historikuppdateringar och behåller generationen som skydd efter rensning. En versionskonflikt ger ett tydligt fel i stället för en tyst överskrivning.
- Chatten hölls skrivpausad under databasändringen och efterkontrollerna. Den öppnades först efter godkända isolerade och publika prov. Auto-Deploy lämnades avstängt.

## Verifiering

| Kontroll | Resultat |
| --- | --- |
| Ordinarie GitHub CI, inklusive enhets- och API-tester, AI-utvärderingar, webbläsartester, typ- och schemakontroll samt produktionsbygge | **PASS** före produktionsmigreringen. |
| Isolerad PostgreSQL 17-repetition, inklusive låsning, timeout, rollback, rättigheter och syntetisk historik | **PASS**. |
| Produktionens schema, RPC, migrationsstatus och nekade äldre direkta skrivningar | **PASS** efter migrationen. |
| Syntetiska konton: ägarisolering, samtycke, konkurrerande skrivningar, versionskonflikt, rensning och skydd mot återuppstånden historik | **PASS** via isolerad testväg. |
| Chromium: synkvarning vid nätverksfel och konflikt, bevarad öppen konversation och ingen falsk sparbekräftelse | **PASS** via tillfällig loopback-process. Processen avslutades efter provet. |
| Publik chatt, autentiserad historiksynk med syntetiska data, dagbok, Återblick och stödresurser | **PASS** efter återöppning. Syntetiska historikrader rensades. |

## Slutstatus och kvarstående driftpunkter

Den publika chatten svarade efter återöppningen med protokoll 2 och aktiv skrivfunktion. De genomförda röktesterna visade inga kritiska avvikelser. Ingen ny kod, migration eller infrastrukturändring ingår i denna dokumentations-PR.

- **Auto-Deploy är fortsatt Off.** Återaktivering kräver separat beslut efter längre stabil drift.
- **En faktisk återställning från fysisk backup är ännu oprövad.** Backupens tillgänglighet verifierades inför migrationen, men ett återställningsprov genomfördes inte.
- **Produktionsstatistiken har begränsad granularitet.** Aggregerade HTTP-statusar kunde kontrolleras, men en fördelning av applikationens felkoder efter återöppningen kunde inte fastställas.
