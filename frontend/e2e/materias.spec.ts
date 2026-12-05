import { test, expect } from '@playwright/test';
import { createTestSession } from './fixtures/session-fixture';
import { seedAndGoto } from './fixtures/seed';

/**
 * E2E: materias — `components/materias/*`, the sidebar's "Materias" section
 * and the library's "Por materia" grouping.
 *
 * One flow, end to end: create "Física I" (the subject of a seeded class, so
 * the class joins it), build its programme by hand, find it in the sidebar,
 * delete it keeping its classes, and find the class under "Sin materia".
 */

const CLASS = createTestSession({
  id: 'materias-fisica-1',
  title: 'Leyes de Newton',
  course: 'Física I',
});

test.describe('Materias', () => {
  test('create, build by hand, see in the sidebar, delete keeping the classes', async ({ page }) => {
    await seedAndGoto(page, [CLASS], '/materias');
    const main = page.locator('#main-content');
    await expect(main.getByRole('heading', { level: 1, name: 'Materias' })).toBeVisible();

    // The sidebar has its own "Nueva materia" button: use the page's.
    await main.getByRole('button', { name: 'Nueva materia' }).click();
    const create = page.getByRole('dialog', { name: 'Nueva materia' });
    await create.getByLabel('Nombre').fill('Física I');
    await create.getByRole('button', { name: 'Crear materia' }).click();

    await expect(page).toHaveURL(/\/materias\/course%3Afisica%20i$/);
    await expect(main.getByRole('heading', { level: 1, name: 'Física I' })).toBeVisible();
    // The seeded class joined it: no programme yet, so it is listed as a class.
    await expect(main.getByRole('link', { name: /Leyes de Newton/ })).toBeVisible();

    // Programme by hand: the editor opens with one week.
    await main.getByRole('button', { name: 'Armalo a mano' }).click();
    await main.getByRole('button', { name: 'Agregar tema a Semana 1' }).click();
    await main.getByLabel('Tema 1 de Semana 1').fill('Cinemática');
    await main.getByRole('button', { name: 'Agregar semana' }).click();
    await main.getByRole('button', { name: 'Agregar tema a Semana 2' }).click();
    await main.getByLabel('Tema 1 de Semana 2').fill('Dinámica');
    await main.getByRole('button', { name: 'Guardar programa' }).click();

    const week1 = main.getByRole('region', { name: 'Semana 1' });
    await expect(week1.getByText('Cinemática')).toBeVisible();
    await expect(week1.getByText('Pendiente')).toBeVisible();
    await expect(main.getByRole('region', { name: 'Semana 2' }).getByText('Dinámica')).toBeVisible();

    // In the sidebar, under this semester's materias.
    const sidebarMaterias = page.getByRole('navigation', { name: 'Materias' });
    await expect(sidebarMaterias.getByRole('link', { name: 'Física I' })).toBeVisible();

    // Delete: the default keeps the classes, in "Sin materia".
    await main.getByRole('button', { name: 'Opciones de la materia' }).click();
    await page.getByRole('menuitem', { name: 'Eliminar materia' }).click();
    const remove = page.getByRole('dialog', { name: 'Eliminar Física I' });
    await expect(remove.getByRole('radio', { name: /Mover sus clases a Sin materia/ })).toBeChecked();
    await remove.getByRole('button', { name: 'Eliminar materia' }).click();

    await expect(page).toHaveURL(/\/materias$/);
    await expect(sidebarMaterias.getByRole('link', { name: 'Física I' })).toHaveCount(0);

    await page.goto('/library?agrupar=materia', { waitUntil: 'domcontentloaded' });
    const loose = page.getByRole('region', { name: /Sin materia/ });
    await expect(loose.getByText(CLASS.title)).toBeVisible();
  });
});
