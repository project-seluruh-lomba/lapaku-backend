-- Gabungkan kategori produk lama ke kategori utama:
-- Kue Basah & Tradisional + Pastry & Roti -> Makanan
-- Hampers & Paket (produk kerajinan tangan) -> Kerajinan

UPDATE `Product` p
JOIN `Category` old ON p.categoryId = old.id
JOIN `Category` target ON target.slug = 'makanan'
SET p.categoryId = target.id
WHERE old.slug IN ('kue-basah-tradisional', 'pastry-roti');

UPDATE `Product` p
JOIN `Category` old ON p.categoryId = old.id
JOIN `Category` target ON target.slug = 'kerajinan'
SET p.categoryId = target.id
WHERE old.slug = 'hampers-paket';

DELETE old FROM `Category` old
LEFT JOIN `Product` p ON p.categoryId = old.id
WHERE old.slug IN ('kue-basah-tradisional', 'pastry-roti', 'hampers-paket')
  AND p.id IS NULL;
