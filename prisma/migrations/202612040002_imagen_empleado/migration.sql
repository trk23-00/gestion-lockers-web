BEGIN;

ALTER TABLE empleado ADD COLUMN imagen TEXT;

UPDATE empleado
SET imagen = 'https://res.cloudinary.com/nwplvlm9/image/upload/v1795532976/yalita/1/bd388079-7d06-48e8-8cbb-dfe16b7b80dd.jpg';

ALTER TABLE empleado
    ALTER COLUMN imagen SET NOT NULL,
    ADD CONSTRAINT empleado_imagen_cloudinary_check
    CHECK (imagen ~ '^https://res[.]cloudinary[.]com/[A-Za-z0-9_-]+/image/upload/[^[:space:]]+$');

COMMIT;
