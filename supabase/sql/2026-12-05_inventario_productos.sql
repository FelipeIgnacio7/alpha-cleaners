-- Inventario con productos propios (05-12-2026): solo los productos marcados aparecen en la pestaña Inventario,
-- no los servicios de lavado. Un producto nuevo se crea desde el inventario y queda también a la venta en la caja.
alter table caja_servicios add column if not exists en_inventario boolean not null default false;
alter table caja_servicios add column if not exists categoria text;

update caja_servicios set en_inventario = true, categoria = 'Accesorios'
where nombre in ('Limpia parabrisa', 'Paños', 'Producto', 'AROMATIZANTE', 'Aromatizante Little joe', 'Pino aromatico', 'Plumillas')
  and categoria is null;
update caja_servicios set en_inventario = true, categoria = 'Bebidas' where nombre = 'Bebestible' and categoria is null;
update caja_servicios set en_inventario = true, categoria = 'Snacks' where nombre = 'Snacks' and categoria is null;
