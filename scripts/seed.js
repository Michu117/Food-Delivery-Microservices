// scripts/seed.js — datos de demostración de SkyDish ("Patio de comidas").
//
// Carga (de forma idempotente, puede ejecutarse las veces que haga falta):
//   - 1 usuario `admin`
//   - 3 locales con su usuario `local`
//   - 5 platos por local (con imagen en /uploads/seed-*.jpg)
//   - 1 usuario `cliente` de prueba
//
// Contraseña de todos los usuarios: SEED_PASSWORD (por defecto SkyDish2026!).
// Corre dentro de Compose con `docker compose up seed` o al levantar todo.

import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/skydish';
const SEED_PASSWORD = process.env.SEED_PASSWORD || 'SkyDish2026!';

// --- Esquemas (esquema final del plan; llega a los servicios en Fases 2 y 3) ---

const usuarioSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    rol: { type: String, enum: ['admin', 'local', 'cliente'], required: true },
    restauranteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Local' },
  },
  { timestamps: true }
);

const localSchema = new mongoose.Schema(
  {
    nombre: { type: String, required: true },
    descripcion: { type: String, default: '' },
    logo: { type: String, default: '' },
    abierto: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const platoSchema = new mongoose.Schema(
  {
    local: { type: mongoose.Schema.Types.ObjectId, ref: 'Local', required: true },
    nombre: { type: String, required: true },
    descripcion: { type: String, default: '' },
    precio: { type: Number, required: true },
    imagen: { type: String, required: true },
    categoria: { type: String, default: 'Platos' },
    disponible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Usuario = mongoose.model('Usuario', usuarioSchema);
const Local = mongoose.model('Local', localSchema);
const Plato = mongoose.model('Plato', platoSchema);

// --- Datos -----------------------------------------------------------------

const LOCALES = [
  {
    nombre: 'Sabor Lojano',
    descripcion: 'Comida tradicional ecuatoriana en porciones generosas.',
    logo: '/uploads/seed-restaurante-logo.jpg',
    platos: [
      { nombre: 'Ceviche de camarón', descripcion: 'Camarón curado en limón con tomate y cilantro.', precio: 6.5, imagen: '/uploads/seed-ceviche.jpg', categoria: 'Platos fuertes' },
      { nombre: 'Lomo saltado', descripcion: 'Lomo de res salteado con cebolla, tomate y papas fritas.', precio: 7.9, imagen: '/uploads/seed-lomo-saltado.jpg', categoria: 'Platos fuertes' },
      { nombre: 'Fanesca', descripcion: 'Sopa de granos y pescado, típica de Semana Santa.', precio: 5.5, imagen: '/uploads/seed-fanesca.jpg', categoria: 'Platos fuertes' },
      { nombre: 'Hornado', descripcion: 'Chancho al horno con mote y ensalada.', precio: 6.9, imagen: '/uploads/seed-hornado.jpg', categoria: 'Platos fuertes' },
      { nombre: 'Empanada de viento', descripcion: 'Empanada frita rellena de queso y cebollín.', precio: 1.5, imagen: '/uploads/seed-empanada.jpg', categoria: 'Entradas' },
    ],
  },
  {
    nombre: 'Pizzería Napoli',
    descripcion: 'Pizzas al horno de leña, pastas caseras y postres italianos.',
    logo: '/uploads/seed-pizzeria-logo.jpg',
    platos: [
      { nombre: 'Pizza Margherita', descripcion: 'Salsa de tomate, mozzarella y albahaca fresca.', precio: 8.9, imagen: '/uploads/seed-pizza.jpg', categoria: 'Pizzas' },
      { nombre: 'Lasagna de la casa', descripcion: 'Capas de pasta, ragú de res y bechamel.', precio: 7.5, imagen: '/uploads/seed-lasagna.jpg', categoria: 'Pastas' },
      { nombre: 'Spaghetti boloñesa', descripcion: 'Espagueti con salsa de carne y parmesano.', precio: 6.9, imagen: '/uploads/seed-spaghetti.jpg', categoria: 'Pastas' },
      { nombre: 'Calzone de jamón', descripcion: 'Pizza doblada rellena de jamón y queso.', precio: 7.2, imagen: '/uploads/seed-calzone.jpg', categoria: 'Pizzas' },
      { nombre: 'Tiramisú', descripcion: 'Postre de café, mascarpone y cacao.', precio: 4.5, imagen: '/uploads/seed-tiramisu.jpg', categoria: 'Postres' },
    ],
  },
  {
    nombre: 'Jugos del Valle',
    descripcion: 'Jugos naturales, licuados y bebidas frías recién hechas.',
    logo: '/uploads/seed-jugo-naranja.jpg',
    platos: [
      { nombre: 'Jugo de naranja', descripcion: 'Naranjas exprimidas al momento, sin azúcar.', precio: 2.5, imagen: '/uploads/seed-jugo-naranja.jpg', categoria: 'Bebidas' },
      { nombre: 'Limonada de hierbabuena', descripcion: 'Limonada fresca con hierbabuena.', precio: 2.0, imagen: '/uploads/seed-limonada.jpg', categoria: 'Bebidas' },
      { nombre: 'Agua de coco', descripcion: 'Coco natural servido frío.', precio: 2.8, imagen: '/uploads/seed-agua-coco.jpg', categoria: 'Bebidas' },
      { nombre: 'Smoothie de frutas', descripcion: 'Mix de frutas de temporada licuadas con yogur.', precio: 3.5, imagen: '/uploads/seed-smoothie.jpg', categoria: 'Bebidas' },
      { nombre: 'Milkshake de fresa', descripcion: 'Helado de vainilla con fresas y leche.', precio: 3.9, imagen: '/uploads/seed-milkshake.jpg', categoria: 'Bebidas' },
    ],
  },
];

const USUARIOS_LOCALES = [
  { nombre: 'Cocina Sabor Lojano', email: 'local@saborlojano.com' },
  { nombre: 'Cocina Pizzería Napoli', email: 'local@napoli.com' },
  { nombre: 'Cocina Jugos del Valle', email: 'local@jugosdelvalle.com' },
];

const ADMIN = { nombre: 'Administrador SkyDish', email: 'admin@skydish.com' };
const CLIENTE = { nombre: 'Cliente Demo', email: 'cliente@demo.com' };

// --- Carga -----------------------------------------------------------------

async function upsert(schemaModel, filtro, datos) {
  await schemaModel.updateOne(filtro, { $setOnInsert: datos }, { upsert: true });
  return schemaModel.findOne(filtro);
}

async function main() {
  await mongoose.connect(MONGO_URI);
  console.log(`Conectado a ${MONGO_URI}`);

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);

  // 1 admin
  await upsert(Usuario, { email: ADMIN.email }, {
    nombre: ADMIN.nombre,
    email: ADMIN.email,
    passwordHash,
    rol: 'admin',
  });

  // Locales + sus usuarios `local`
  for (let i = 0; i < LOCALES.length; i++) {
    const datos = LOCALES[i];
    const local = await upsert(Local, { nombre: datos.nombre }, {
      nombre: datos.nombre,
      descripcion: datos.descripcion,
      logo: datos.logo,
      abierto: true,
    });

    const usuarioLocal = USUARIOS_LOCALES[i];
    await upsert(Usuario, { email: usuarioLocal.email }, {
      nombre: usuarioLocal.nombre,
      email: usuarioLocal.email,
      passwordHash,
      rol: 'local',
      restauranteId: local._id,
    });

    // 5 platos por local (idempotente por local + nombre)
    for (const plato of datos.platos) {
      const { nombre, descripcion, precio, imagen, categoria } = plato;
      await upsert(Plato, { local: local._id, nombre }, {
        local: local._id,
        nombre,
        descripcion,
        precio,
        imagen,
        categoria,
        disponible: true,
      });
    }
    console.log(`Local "${datos.nombre}": ${datos.platos.length} platos y usuario ${usuarioLocal.email}`);
  }

  // 1 cliente de prueba
  await upsert(Usuario, { email: CLIENTE.email }, {
    nombre: CLIENTE.nombre,
    email: CLIENTE.email,
    passwordHash,
    rol: 'cliente',
  });

  const [u, l, p] = await Promise.all([
    Usuario.countDocuments({}),
    Local.countDocuments({}),
    Plato.countDocuments({}),
  ]);
  console.log(`Seed completado: ${u} usuarios, ${l} locales, ${p} platos.`);
}

main()
  .then(() => mongoose.disconnect())
  .catch(async (err) => {
    console.error('Error en el seed:', err);
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  });
