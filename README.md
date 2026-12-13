# Pauper

App mòbil per a tornejos de Magic: The Gathering Pauper: comptador de vides, registre de tornejos, plans de side i estadístiques.

- **Pàgina:** `index.html` (tota l'app en un fitxer), publicada amb GitHub Pages des de la branca `main`.
- **Dades:** es guarden al mòbil i se sincronitzen amb Supabase quan hi ha connexió.
- **Base de dades:** `supabase.sql` (executar-lo un cop al SQL Editor de Supabase).
- **Partides online (Endstep):** taula `online_games`. S'hi afegeixen enganxant el GAME LOG a l'app o amb l'extensió de Chrome, que desa també l'enfrontament (`match_id`, `game_no`, `match_res`).

## Publicar una versió nova

1. Puja els fitxers canviats a aquest repositori (GitHub → *Add file* → *Upload files* → *Commit changes*).
2. GitHub Pages publica sol en un o dos minuts (pestanya *Actions* → *pages build and deployment*).
3. Cada versió nova ha de tenir el mateix número a `APP_VERSION` (index.html) i a `CACHE` (sw.js).
