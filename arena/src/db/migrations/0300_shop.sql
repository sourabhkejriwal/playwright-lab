-- Shop (Northpeak Outfitters). The catalogue (shop_products, shop_catalog_reviews) is shared by everyone and
-- seeded here; every other table is per user. Stock is never decremented in the shared catalogue: an order adds
-- to shop_stock_holds for its own user, and a user's available stock is products.stock minus their holds, so
-- one account's orders never sell out a product for anyone else. POST /api/shop/reset clears the holds.
CREATE TABLE shop_products (
  id text PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  description text NOT NULL,
  details jsonb NOT NULL DEFAULT '[]',
  tags text NOT NULL DEFAULT '',
  price_cents integer NOT NULL,
  rating_tenths integer NOT NULL,
  review_count integer NOT NULL,
  stock integer NOT NULL,
  sizes jsonb NOT NULL DEFAULT '[]',
  colors jsonb NOT NULL DEFAULT '[]',
  art text NOT NULL,
  popularity integer NOT NULL
);
CREATE INDEX shop_products_category_idx ON shop_products(category);

CREATE TABLE shop_catalog_reviews (
  id text PRIMARY KEY,
  product_id text NOT NULL REFERENCES shop_products(id) ON DELETE CASCADE,
  author text NOT NULL,
  rating integer NOT NULL,
  body text NOT NULL,
  days_ago integer NOT NULL
);
CREATE INDEX shop_catalog_reviews_product_idx ON shop_catalog_reviews(product_id);

-- One row per user who has opened the shop: marks the default data as seeded and holds the cart's coupon.
CREATE TABLE shop_profiles (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  coupon_code text,
  seeded_at timestamptz NOT NULL DEFAULT now()
);

-- removed_at marks a line removed from the cart but still undoable (POST /api/shop/cart/{id}/restore).
CREATE TABLE shop_cart_items (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id),
  size text,
  color text,
  quantity integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz
);
CREATE INDEX shop_cart_items_user_idx ON shop_cart_items(user_id);

CREATE TABLE shop_wishlist (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);

CREATE TABLE shop_orders (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  number text NOT NULL,
  status text NOT NULL,
  subtotal_cents integer NOT NULL,
  discount_cents integer NOT NULL,
  shipping_cents integer NOT NULL,
  tax_cents integer NOT NULL,
  total_cents integer NOT NULL,
  coupon_code text,
  delivery text NOT NULL,
  address jsonb NOT NULL,
  payment jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, number)
);
CREATE INDEX shop_orders_user_idx ON shop_orders(user_id, created_at);

CREATE TABLE shop_order_items (
  id text PRIMARY KEY,
  order_id text NOT NULL REFERENCES shop_orders(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id),
  name text NOT NULL,
  size text,
  color text,
  unit_price_cents integer NOT NULL,
  quantity integer NOT NULL,
  position integer NOT NULL
);
CREATE INDEX shop_order_items_order_idx ON shop_order_items(order_id);

CREATE TABLE shop_reviews (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id),
  author text NOT NULL,
  rating integer NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, product_id)
);

CREATE TABLE shop_stock_holds (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id text NOT NULL REFERENCES shop_products(id),
  quantity integer NOT NULL,
  PRIMARY KEY (user_id, product_id)
);

INSERT INTO shop_products (id, name, category, description, details, tags, price_cents, rating_tenths, review_count, stock, sizes, colors, art, popularity) VALUES
  ('ridgeline-shell-jacket', 'Ridgeline Shell Jacket', 'jackets', 'A three-layer waterproof shell that packs into its own chest pocket. Taped seams, pit zips and a helmet-compatible hood.', '["Waterproof, breathable 3-layer fabric","Pit zips for venting on the climb","Packs into its chest pocket","Weight: 380 g (size M)"]'::jsonb, 'waterproof rain shell hardshell hiking', 18900, 47, 212, 40, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Forest","hex":"#2f5d3a"},{"name":"Slate","hex":"#475569"},{"name":"Ember","hex":"#c2410c"}]'::jsonb, 'jacket', 98),
  ('summit-down-parka', 'Summit Down Parka', 'jackets', 'Responsibly sourced 800-fill down in a parka cut that covers your hips. Built for frozen belay ledges and school runs alike.', '["800-fill responsibly sourced down","Water-resistant outer fabric","Two-way front zip","Weight: 690 g (size M)"]'::jsonb, 'down insulated warm winter puffer', 28900, 48, 146, 12, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Midnight","hex":"#1e293b"},{"name":"Glacier","hex":"#38bdf8"}]'::jsonb, 'jacket', 90),
  ('trailbreak-fleece', 'Trailbreak Fleece', 'jackets', 'A grid fleece midlayer that breathes on the uphill and traps warmth at the top. Thumb loops and a zipped chest pocket.', '["Grid fleece for warmth without bulk","Thumb loops","Zipped chest pocket","Weight: 310 g (size M)"]'::jsonb, 'fleece midlayer warm pullover', 7900, 44, 318, 60, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Moss","hex":"#65a30d"},{"name":"Charcoal","hex":"#374151"},{"name":"Berry","hex":"#9d174d"}]'::jsonb, 'jacket', 86),
  ('drift-insulated-vest', 'Drift Insulated Vest', 'jackets', 'Synthetic insulation that stays warm when damp, in a vest that layers under a shell or over a base layer.', '["Synthetic insulation, warm when wet","Stuffs into a hand pocket","Elastic hem","Weight: 240 g (size M)"]'::jsonb, 'vest gilet insulated synthetic', 11900, 43, 87, 0, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Slate","hex":"#475569"},{"name":"Sand","hex":"#c8a97e"}]'::jsonb, 'vest', 60),
  ('squall-rain-jacket', 'Squall Rain Jacket', 'jackets', 'A light 2.5-layer rain jacket for showers on the trail and the commute home. Adjustable hood and cuffs.', '["2.5-layer waterproof fabric","Adjustable hood and cuffs","Two zipped hand pockets","Weight: 260 g (size M)"]'::jsonb, 'waterproof rain jacket lightweight', 13900, 45, 175, 25, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Sunrise","hex":"#f59e0b"},{"name":"Forest","hex":"#2f5d3a"}]'::jsonb, 'jacket', 80),
  ('canopy-wind-shirt', 'Canopy Wind Shirt', 'jackets', 'An ultralight wind shirt that blocks the breeze on exposed ridges and fits in a fist.', '["Windproof ripstop","Fits in its own pocket","Reflective details","Weight: 95 g (size M)"]'::jsonb, 'windproof wind shirt running ultralight', 6500, 41, 54, 3, '["XS","S","M","L","XL"]'::jsonb, '[{"name":"Stone","hex":"#a8a29e"},{"name":"Glacier","hex":"#38bdf8"}]'::jsonb, 'jacket', 52),
  ('trekker-mid-boot', 'Trekker Mid Boot', 'footwear', 'A waterproof mid-height hiking boot with a grippy lugged outsole and a cushioned midsole for long days.', '["Waterproof membrane","Lugged rubber outsole","Cushioned EVA midsole","Weight: 540 g per boot (size 9)"]'::jsonb, 'hiking boot waterproof ankle support', 15900, 46, 402, 30, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Sand","hex":"#c8a97e"},{"name":"Charcoal","hex":"#374151"}]'::jsonb, 'boot', 96),
  ('trekker-low-hiker', 'Trekker Low Hiker', 'footwear', 'The Trekker Mid Boot’s low-cut sibling: the same grippy sole in a lighter shoe for well-made trails.', '["Breathable mesh upper","Lugged rubber outsole","Protective toe cap","Weight: 410 g per shoe (size 9)"]'::jsonb, 'hiking shoe low trail', 13500, 45, 233, 22, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Charcoal","hex":"#374151"},{"name":"Moss","hex":"#65a30d"}]'::jsonb, 'shoe', 88),
  ('scree-trail-runner', 'Scree Trail Runner', 'footwear', 'A nimble trail running shoe with a rock plate and sticky rubber for loose, rocky descents.', '["Rock plate underfoot","Sticky rubber outsole","6 mm drop","Weight: 290 g per shoe (size 9)"]'::jsonb, 'trail running shoe runner', 12900, 44, 190, 18, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Ember","hex":"#c2410c"},{"name":"Glacier","hex":"#38bdf8"}]'::jsonb, 'shoe', 84),
  ('basecamp-camp-slipper', 'Basecamp Camp Slipper', 'footwear', 'Quilted, insulated booties for the tent, the hut and the sofa. Packs flat.', '["Synthetic insulation","Grippy sole for hut floors","Packs flat","Weight: 180 g per pair (size 9)"]'::jsonb, 'slipper camp booties warm', 4900, 42, 66, 40, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Berry","hex":"#9d174d"},{"name":"Slate","hex":"#475569"}]'::jsonb, 'slipper', 50),
  ('alpine-guide-boot', 'Alpine Guide Boot', 'footwear', 'A stiff, crampon-compatible mountaineering boot for glacier travel and alpine routes.', '["Crampon compatible","Insulated and waterproof","Integrated gaiter","Weight: 820 g per boot (size 9)"]'::jsonb, 'mountaineering boot crampon alpine', 24900, 49, 58, 0, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Ember","hex":"#c2410c"},{"name":"Charcoal","hex":"#374151"}]'::jsonb, 'boot', 72),
  ('riverstone-sandal', 'Riverstone Sandal', 'footwear', 'A strappy sandal that grips wet rock, dries fast and stays put on river crossings.', '["Quick-drying straps","Wet-grip outsole","Adjustable heel strap","Weight: 260 g per sandal (size 9)"]'::jsonb, 'sandal water river summer', 5900, 39, 121, 35, '["7","8","9","10","11","12"]'::jsonb, '[{"name":"Stone","hex":"#a8a29e"},{"name":"Forest","hex":"#2f5d3a"}]'::jsonb, 'sandal', 58),
  ('cirque-35-daypack', 'Cirque 35 Daypack', 'packs', 'A 35-litre pack for big days: ventilated back panel, hip belt pockets and a rain cover in the base.', '["35 litres","Ventilated back panel","Integrated rain cover","Weight: 1.1 kg"]'::jsonb, 'daypack backpack hiking 35 litre', 14900, 47, 264, 20, '["S/M","M/L"]'::jsonb, '[{"name":"Forest","hex":"#2f5d3a"},{"name":"Ember","hex":"#c2410c"}]'::jsonb, 'pack', 94),
  ('ascent-65-backpack', 'Ascent 65 Backpack', 'packs', 'A 65-litre trekking pack with an adjustable back system that carries heavy loads in comfort for a week or more.', '["65 litres plus 10 litre extension","Adjustable back length","Front stretch pocket","Weight: 2.1 kg"]'::jsonb, 'backpack trekking expedition 65 litre multi-day', 27900, 48, 131, 8, '["S/M","M/L"]'::jsonb, '[{"name":"Slate","hex":"#475569"},{"name":"Glacier","hex":"#38bdf8"}]'::jsonb, 'pack', 82),
  ('switchback-18-pack', 'Switchback 18 Pack', 'packs', 'A slim 18-litre pack for short hikes and daily carry, with a padded laptop sleeve.', '["18 litres","Padded laptop sleeve","Water bottle side pockets","Weight: 520 g"]'::jsonb, 'small daypack commuter 18 litre', 8900, 43, 150, 45, '[]'::jsonb, '[{"name":"Charcoal","hex":"#374151"},{"name":"Sunrise","hex":"#f59e0b"}]'::jsonb, 'pack', 70),
  ('hydra-running-vest', 'Hydra Running Vest', 'packs', 'A close-fitting running vest with two soft flasks up front and room for a jacket behind.', '["8 litres","Two 500 ml soft flasks included","Bounce-free fit","Weight: 240 g"]'::jsonb, 'running vest hydration trail', 10900, 42, 77, 0, '["S","M","L"]'::jsonb, '[{"name":"Glacier","hex":"#38bdf8"},{"name":"Ember","hex":"#c2410c"}]'::jsonb, 'vest', 56),
  ('traverse-hip-pack', 'Traverse Hip Pack', 'packs', 'A two-litre hip pack for phone, keys and snacks, worn round the waist or across the chest.', '["2 litres","Wear on the hip or across the chest","Hidden zip pocket","Weight: 130 g"]'::jsonb, 'hip pack bum bag waist', 3900, 40, 98, 50, '[]'::jsonb, '[{"name":"Moss","hex":"#65a30d"},{"name":"Midnight","hex":"#1e293b"}]'::jsonb, 'hippack', 54),
  ('portage-duffel-60', 'Portage Duffel 60', 'packs', 'A burly 60-litre duffel with backpack straps, for flights, road trips and expedition kit.', '["60 litres","Stowable backpack straps","Weatherproof fabric","Weight: 1.3 kg"]'::jsonb, 'duffel bag travel 60 litre', 12900, 46, 112, 15, '[]'::jsonb, '[{"name":"Sunrise","hex":"#f59e0b"},{"name":"Charcoal","hex":"#374151"}]'::jsonb, 'duffel', 64),
  ('aurora-2-tent', 'Aurora 2 Tent', 'camping', 'A freestanding two-person backpacking tent with two doors, two porches and a quick clip-up pitch.', '["Sleeps 2","Two doors and two porches","Freestanding","Packed weight: 1.6 kg"]'::jsonb, 'tent two person backpacking', 34900, 47, 189, 10, '[]'::jsonb, '[{"name":"Moss","hex":"#65a30d"},{"name":"Sunrise","hex":"#f59e0b"}]'::jsonb, 'tent', 92),
  ('lowland-3-tent', 'Lowland 3 Tent', 'camping', 'A roomy three-person tent with full standing height in the porch, for camping weekends and festivals.', '["Sleeps 3","Large standing-height porch","Colour-coded poles","Packed weight: 3.4 kg"]'::jsonb, 'tent three person family camping', 42900, 45, 64, 5, '[]'::jsonb, '[{"name":"Forest","hex":"#2f5d3a"},{"name":"Stone","hex":"#a8a29e"}]'::jsonb, 'tent', 66),
  ('emberline-sleeping-bag', 'Emberline Sleeping Bag', 'camping', 'A three-season down sleeping bag rated to −7 °C, with a draught collar and a two-way zip.', '["Comfort rating −1 °C, limit −7 °C","Draught collar","Compression sack included","Weight: 980 g"]'::jsonb, 'sleeping bag down three season', 19900, 46, 143, 14, '[]'::jsonb, '[{"name":"Ember","hex":"#c2410c"},{"name":"Midnight","hex":"#1e293b"}]'::jsonb, 'sleepingbag', 76),
  ('featherlite-sleeping-pad', 'Featherlite Sleeping Pad', 'camping', 'An inflatable sleeping pad that packs to the size of a water bottle and inflates in a dozen breaths.', '["R-value 4.2","7 cm thick","Pump sack included","Weight: 430 g"]'::jsonb, 'sleeping pad mat inflatable', 11900, 44, 206, 0, '[]'::jsonb, '[{"name":"Sunrise","hex":"#f59e0b"},{"name":"Glacier","hex":"#38bdf8"}]'::jsonb, 'pad', 74),
  ('spark-mini-stove', 'Spark Mini Stove', 'camping', 'A tiny canister stove with a piezo igniter that boils a litre of water in about four minutes.', '["Boils 1 litre in about 4 minutes","Piezo igniter","Folds to fit in a mug","Weight: 85 g"]'::jsonb, 'stove gas cooking camping', 6900, 45, 158, 25, '[]'::jsonb, '[{"name":"Stone","hex":"#a8a29e"}]'::jsonb, 'stove', 68),
  ('glowworm-lantern', 'Glowworm Lantern', 'camping', 'A rechargeable lantern with warm and bright modes that hangs from a tent loop or stands on a table.', '["Up to 300 lumens","USB-C rechargeable","Warm and bright modes","Weight: 190 g"]'::jsonb, 'lantern light rechargeable camping', 4500, 43, 88, 30, '[]'::jsonb, '[{"name":"Sunrise","hex":"#f59e0b"},{"name":"Moss","hex":"#65a30d"}]'::jsonb, 'lantern', 48),
  ('trail-merino-socks', 'Trail Merino Socks', 'accessories', 'Cushioned merino-blend hiking socks that stay fresh on multi-day trips.', '["Merino wool blend","Cushioned sole","Seamless toe","Sold as a pair"]'::jsonb, 'socks merino wool hiking', 2200, 45, 512, 100, '["S","M","L"]'::jsonb, '[{"name":"Charcoal","hex":"#374151"},{"name":"Berry","hex":"#9d174d"}]'::jsonb, 'socks', 78),
  ('peak-beanie', 'Peak Beanie', 'accessories', 'A soft rib-knit beanie with a fleece-lined band over the ears.', '["Recycled wool blend","Fleece-lined ear band","One size","Weight: 70 g"]'::jsonb, 'beanie hat wool winter', 2900, 44, 143, 60, '[]'::jsonb, '[{"name":"Ember","hex":"#c2410c"},{"name":"Forest","hex":"#2f5d3a"},{"name":"Midnight","hex":"#1e293b"}]'::jsonb, 'beanie', 62),
  ('beam-300-headlamp', 'Beam 300 Headlamp', 'accessories', 'A 300-lumen rechargeable headlamp with a red night mode and a lock so it never turns on in your pack.', '["300 lumens","Red night mode","USB-C rechargeable","Weight: 75 g"]'::jsonb, 'headlamp torch light rechargeable', 4900, 46, 276, 40, '[]'::jsonb, '[{"name":"Charcoal","hex":"#374151"},{"name":"Sunrise","hex":"#f59e0b"}]'::jsonb, 'headlamp', 73),
  ('tarn-insulated-bottle', 'Tarn Insulated Bottle', 'accessories', 'A 750 ml vacuum-insulated bottle that keeps drinks cold for a day or hot through the morning.', '["750 ml","Cold 24 h, hot 12 h","Leak-proof lid","Weight: 360 g"]'::jsonb, 'bottle water insulated flask', 3500, 47, 390, 70, '[]'::jsonb, '[{"name":"Glacier","hex":"#38bdf8"},{"name":"Forest","hex":"#2f5d3a"},{"name":"Stone","hex":"#a8a29e"}]'::jsonb, 'bottle', 71),
  ('cascade-trekking-poles', 'Cascade Trekking Poles', 'accessories', 'A pair of three-section aluminium trekking poles with quick locks and cork grips.', '["Adjusts from 105 to 135 cm","Quick-lock sections","Cork grips","Weight: 520 g per pair"]'::jsonb, 'trekking poles hiking sticks', 9900, 45, 101, 20, '[]'::jsonb, '[{"name":"Slate","hex":"#475569"}]'::jsonb, 'poles', 61),
  ('grip-softshell-gloves', 'Grip Softshell Gloves', 'accessories', 'Stretchy softshell gloves with touchscreen fingertips and a grippy palm.', '["Wind-resistant softshell","Touchscreen fingertips","Grippy palm","Weight: 60 g per pair"]'::jsonb, 'gloves softshell touchscreen', 3900, 41, 72, 2, '["S","M","L","XL"]'::jsonb, '[{"name":"Charcoal","hex":"#374151"}]'::jsonb, 'gloves', 46);

INSERT INTO shop_catalog_reviews (id, product_id, author, rating, body, days_ago) VALUES
  ('crv_01', 'ridgeline-shell-jacket', 'Maya R.', 5, 'Kept me dry through a full day of sideways rain on the ridge. The pit zips are a lifesaver on the climbs.', 12),
  ('crv_02', 'ridgeline-shell-jacket', 'Tomasz K.', 4, 'Great shell, packs small. Sleeves run a little long for me.', 30),
  ('crv_03', 'summit-down-parka', 'Priya S.', 5, 'Warmest jacket I have owned. Worth every cent for winter mornings.', 18),
  ('crv_04', 'trekker-mid-boot', 'Jordan L.', 5, 'Comfortable straight out of the box. No blisters on a 20 km day.', 9),
  ('crv_05', 'trekker-mid-boot', 'Sam O.', 4, 'Solid grip on wet rock. Laces could be longer.', 41),
  ('crv_06', 'trekker-low-hiker', 'Elif D.', 4, 'Light and grippy. My go-to for summer trails.', 22),
  ('crv_07', 'cirque-35-daypack', 'Noah B.', 5, 'The back panel actually works: far less sweaty than my old pack.', 15),
  ('crv_08', 'aurora-2-tent', 'Hana W.', 5, 'Pitches in five minutes and stood up to a windy night on the fell.', 27),
  ('crv_09', 'aurora-2-tent', 'Luis M.', 4, 'Roomy for two, but the porch is tight with two packs.', 52),
  ('crv_10', 'tarn-insulated-bottle', 'Grace T.', 5, 'Ice still rattling at the end of a hot day. No leaks in my bag.', 6),
  ('crv_11', 'scree-trail-runner', 'Ade F.', 4, 'Confident on loose descents. Runs half a size small.', 33),
  ('crv_12', 'riverstone-sandal', 'Chloe P.', 3, 'Grippy, but the straps rubbed until they softened up.', 19);
