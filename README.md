# Pauper

App mòbil per a tornejos de Magic: The Gathering Pauper: comptador de vides, registre de tornejos, plans de side i estadístiques.

- **Pàgina:** `index.html` (tota l'app en un fitxer), publicada amb Netlify.
- **Dades:** es guarden al mòbil i se sincronitzen amb Supabase quan hi ha connexió.
- **Base de dades:** `supabase.sql` (executar-lo un cop al SQL Editor de Supabase).

## Publicar una versió nova

1. Puja els fitxers canviats a aquest repositori (GitHub → *Add file* → *Upload files* → *Commit changes*).
2. Netlify publica sol en un minut.
3. Cada versió nova ha de tenir el mateix número a `APP_VERSION` (index.html) i a `CACHE` (sw.js).
Publicat a GitHub Pages
