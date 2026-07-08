import { PrismaClient, Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  { code: 'products.create', name: 'Create Products' },
  { code: 'products.edit', name: 'Edit Products' },
  { code: 'products.delete', name: 'Delete Products' },
  { code: 'stock.transfer', name: 'Transfer Stock' },
  { code: 'reports.view', name: 'View Reports' },
  { code: 'purchases.approve', name: 'Approve Purchases' },
  { code: 'sales.void', name: 'Void Sales' },
  { code: 'users.manage', name: 'Manage Users' },
  { code: 'roles.manage', name: 'Manage Roles' },
  { code: 'stores.manage', name: 'Manage Stores' },
  { code: 'audit.view', name: 'View Audit Logs' },
];

const ROLES = [
  {
    name: 'System Administrator',
    description: 'Full system access',
    permissions: PERMISSIONS.map((p) => p.code),
  },
  {
    name: 'Store Manager',
    description: 'Store operations and reporting',
    permissions: [
      'products.create',
      'products.edit',
      'stock.transfer',
      'reports.view',
      'purchases.approve',
      'sales.void',
    ],
  },
  {
    name: 'Inventory Officer',
    description: 'Inventory and purchasing',
    permissions: ['products.create', 'products.edit', 'stock.transfer', 'purchases.approve'],
  },
  {
    name: 'Cashier',
    description: 'Point of sale operations',
    permissions: ['reports.view'],
  },
];

async function main() {
  for (const perm of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: perm.code },
      update: { name: perm.name },
      create: perm,
    });
  }

  const allPermissions = await prisma.permission.findMany();
  const permByCode = Object.fromEntries(allPermissions.map((p) => [p.code, p.id]));

  for (const roleDef of ROLES) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: { description: roleDef.description },
      create: { name: roleDef.name, description: roleDef.description },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: roleDef.permissions.map((code) => ({
        roleId: role.id,
        permissionId: permByCode[code],
      })),
      skipDuplicates: true,
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({
    where: { name: 'System Administrator' },
  });

  const passwordHash = await bcrypt.hash('Admin@123', 12);

  const admin = await prisma.user.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      fullName: 'System Administrator',
      username: 'admin',
      email: 'admin@retailerp.local',
      phoneNumber: '',
      passwordHash,
      roleId: adminRole.id,
      isActive: true,
    },
  });

  const mainStore = await prisma.store.upsert({
    where: { code: 'MAIN' },
    update: {},
    create: {
      name: 'Main Store',
      code: 'MAIN',
      address: 'Head Office',
      contactNumber: '',
      email: 'main@retailerp.local',
      managerId: admin.id,
      status: 'ACTIVE',
    },
  });

  await prisma.userStore.upsert({
    where: { userId_storeId: { userId: admin.id, storeId: mainStore.id } },
    update: {},
    create: { userId: admin.id, storeId: mainStore.id },
  });

  const electronics = await prisma.department.upsert({
    where: { name: 'Electronics' },
    update: {},
    create: { name: 'Electronics' },
  });

  const groceries = await prisma.department.upsert({
    where: { name: 'Groceries' },
    update: {},
    create: { name: 'Groceries' },
  });

  const phones = await prisma.subDepartment.upsert({
    where: { departmentId_name: { departmentId: electronics.id, name: 'Phones' } },
    update: {},
    create: { name: 'Phones', departmentId: electronics.id },
  });

  const beverages = await prisma.subDepartment.upsert({
    where: { departmentId_name: { departmentId: groceries.id, name: 'Beverages' } },
    update: {},
    create: { name: 'Beverages', departmentId: groceries.id },
  });

  const existingSupplier = await prisma.supplier.findFirst({
    where: { name: 'Global Supplies Ltd' },
  });
  if (!existingSupplier) {
    await prisma.supplier.create({
      data: {
        name: 'Global Supplies Ltd',
        contactPerson: 'Jane Doe',
        phoneNumber: '+1234567890',
        email: 'orders@globalsupplies.com',
        address: '100 Warehouse Road',
      },
    });
  }

  const tshirt = await prisma.product.upsert({
    where: { sku: 'TSHIRT-001' },
    update: {},
    create: {
      name: 'Classic T-Shirt',
      sku: 'TSHIRT-001',
      departmentId: electronics.id,
      costPrice: new Prisma.Decimal(8),
      sellingPrice: new Prisma.Decimal(19.99),
      reorderLevel: 10,
    },
  });

  const variants = [
    { sku: 'TSHIRT-001-RS', barcode: '8901001001001', color: 'Red', size: 'Small', stock: 5 },
    { sku: 'TSHIRT-001-RM', barcode: '8901001001002', color: 'Red', size: 'Medium', stock: 3 },
    { sku: 'TSHIRT-001-BS', barcode: '8901001001003', color: 'Blue', size: 'Small', stock: 8 },
  ];

  for (const v of variants) {
    const variant = await prisma.productVariant.upsert({
      where: { sku: v.sku },
      update: {},
      create: {
        productId: tshirt.id,
        sku: v.sku,
        barcode: v.barcode,
        color: v.color,
        size: v.size,
      },
    });

    await prisma.storeStock.upsert({
      where: { storeId_variantId: { storeId: mainStore.id, variantId: variant.id } },
      update: { quantity: v.stock },
      create: { storeId: mainStore.id, variantId: variant.id, quantity: v.stock },
    });
  }

  await prisma.product.upsert({
    where: { sku: 'WATER-500' },
    update: {},
    create: {
      name: 'Bottled Water 500ml',
      sku: 'WATER-500',
      departmentId: groceries.id,
      subDepartmentId: beverages.id,
      costPrice: new Prisma.Decimal(0.35),
      sellingPrice: new Prisma.Decimal(1.0),
      reorderLevel: 50,
      barcode: '8901002001001',
      variants: {
        create: { sku: 'WATER-500', barcode: '8901002001001' },
      },
    },
  });

  const waterVariant = await prisma.productVariant.findUniqueOrThrow({
    where: { sku: 'WATER-500' },
  });

  await prisma.storeStock.upsert({
    where: { storeId_variantId: { storeId: mainStore.id, variantId: waterVariant.id } },
    update: { quantity: 25 },
    create: { storeId: mainStore.id, variantId: waterVariant.id, quantity: 25 },
  });

  console.log('Seed complete.');
  console.log('  Login: admin / Admin@123');
  console.log('  Email: admin@retailerp.local');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
