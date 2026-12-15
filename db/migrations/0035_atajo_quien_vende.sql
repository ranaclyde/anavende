-- Con la barra, como lo guarda el sanitizador (modules/content/markdown.ts).
UPDATE legal_pages
   SET content    = replace(content, '**Completar: nombre o razón social, CUIT y domicilio.**', '\[quien-vende]'),
       updated_at = now()
 WHERE slug IN ('terminos', 'privacidad')
   AND position('**Completar: nombre o razón social, CUIT y domicilio.**' in content) > 0;
