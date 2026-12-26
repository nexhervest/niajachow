-- OPTIONAL sample shops so you can test before real vendors join. Delete them before launch.
with v as (insert into vendors(shop_name,area,lat,lng,approved,city_id) values
 ('Mama T''s Kitchen','Bodija',7.4290,3.9120,true,(select id from cities where name='Ibadan')),('Buka Corner','Mokola',7.4010,3.8960,true,(select id from cities where name='Ibadan')),('Street Bites','Agodi',7.4030,3.9050,true,(select id from cities where name='Ibadan')) returning id,shop_name)
insert into menu_items(vendor_id,name,category,price,emoji)
select v.id,m.n,m.c,m.p,m.e from v join (values
 ('Mama T''s Kitchen','Jollof Rice & Chicken','Spooned',3500,'🍛'),('Mama T''s Kitchen','Fried Rice & Plantain','Spooned',3500,'🍚'),('Mama T''s Kitchen','Pepper Soup (Goat)','Soup',3800,'🍖'),
 ('Buka Corner','Amala, Ewedu & Gbegiri','Swallow',2800,'🥣'),('Buka Corner','Pounded Yam & Egusi','Swallow',4200,'🍲'),('Buka Corner','Efo Riro & Eba','Swallow',3000,'🥬'),
 ('Street Bites','Suya (Beef) – Big','Grills',2500,'🍢'),('Street Bites','Moi Moi & Pap','Snacks',1500,'🥘'),('Street Bites','Zobo (1 litre)','Drinks',1000,'🥤')
) as m(s,n,c,p,e) on m.s=v.shop_name;
