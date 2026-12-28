/**
 * Användarsynlig, verifierad information om var innehåll finns i MittPsyke.
 *
 * Håll denna liten och använd den där samma uppgift upprepas. Den beskriver
 * bara appens egen lagring och överföring; en extern leverantörs retention
 * konfigureras inte här.
 */
export const dataflowCopy = {
	anonymousDiary: {
		hero: 'När lokal lagring är tillgänglig sparas ditt utkast i den här webbläsaren.',
		storage:
			'När lokal lagring är tillgänglig sparas dagboksutkastet i den här webbläsaren på den här enheten. Om lagringen blockeras kan utkastet försvinna när du lämnar sidan. Utkastet kan också försvinna om du rensar utkastet, tömmer webbplatsens data eller använder privat läge.',
		transfer:
			'Medan du skriver skickas den inte till MittPsyke, Supabase eller OpenAI.',
		short:
			'Du kan skriva ett dagboksutkast utan konto. När lokal lagring är tillgänglig sparas utkastet i den här webbläsaren. Medan du skriver skickas texten inte till MittPsyke eller OpenAI.'
	},
	guestChat: {
		retention:
			'MittPsyke sparar inte gästchattens text i Supabase eller i webbläsarens lokala lagring. I MittPsykes chatt visas gästkonversationen i den öppna vyn och försvinner därifrån när du laddar om sidan eller lämnar chatten.',
		aiTransfer:
			'När du skickar ett meddelande behandlas det på MittPsykes server. När AI används för svaret skickas meddelandet och en begränsad del av samtalet till OpenAI.'
	},
	accountChat: {
		storage:
			'När du är inloggad sparas chattmeddelanden i Supabase. En kortare återupptagningshistorik kan också finnas lokalt i din webbläsare.',
		retention:
			'Databasinnehållet tas bort när du raderar kontot. Rensa historik rensar bara återupptagningshistoriken, inte den sparade konversationen.'
	},
	savedDiary: {
		storage:
			'Sparade dagbokstexter lagras i Supabase tills du raderar inlägget eller kontot.',
		aiTransfer:
			'Din sparade dagbokstext skickas till en namngiven AI-leverantör först när du aktivt använder en AI-funktion och har gett samtycke för den behandlingen.'
	},
	providerRetention:
		'MittPsyke sätter ingen egen lagringstid hos OpenAI. Hur länge OpenAI behåller uppgifterna beror på deras API-villkor och inställningarna för tjänsten.'
} as const;
