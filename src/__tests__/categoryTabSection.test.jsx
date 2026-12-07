// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import CategoryTabSection from '../components/views/items/CategoryTabSection';

describe('CategoryTabSection regression checks', () => {
  it('renders cleanly and invokes handleOpenAddProduct with selected category name on Add Item click', async () => {
    const handleOpenAddProduct = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CategoryTabSection
          categories={[{ id: 'cat-1', name: 'Electronics' }]}
          selectedCategoryId="cat-1"
          setSelectedCategoryId={vi.fn()}
          products={[{ id: 'p-1', name: 'Keyboard', categories: ['Electronics'], qty: 4, salesPrice: 1200, purchasePrice: 800 }]}
          setCategoryForm={vi.fn()}
          setEditingItem={vi.fn()}
          setModalType={vi.fn()}
          dropdownOpenId={null}
          setDropdownOpenId={vi.fn()}
          handleDeleteCategory={vi.fn()}
          handleOpenAddProduct={handleOpenAddProduct}
          handleOpenEditProduct={vi.fn()}
          handleDeleteProduct={vi.fn()}
          handleMoveItemsToCategory={vi.fn()}
          onNavigateToCreateSale={vi.fn()}
          onNavigateToCreatePurchase={vi.fn()}
        />
      );
    });

    const addItemBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Add Item')
    );
    expect(addItemBtn).toBeDefined();

    await act(async () => {
      addItemBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(handleOpenAddProduct).toHaveBeenCalledTimes(1);
    expect(handleOpenAddProduct).toHaveBeenCalledWith('Electronics');

    root.unmount();
    container.remove();
  });

  it('passes "General" to handleOpenAddProduct when viewing uncategorized items', async () => {
    const handleOpenAddProduct = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CategoryTabSection
          categories={[{ id: 'cat-1', name: 'Electronics' }]}
          selectedCategoryId="not_in_any"
          setSelectedCategoryId={vi.fn()}
          products={[]}
          setCategoryForm={vi.fn()}
          setEditingItem={vi.fn()}
          setModalType={vi.fn()}
          dropdownOpenId={null}
          setDropdownOpenId={vi.fn()}
          handleDeleteCategory={vi.fn()}
          handleOpenAddProduct={handleOpenAddProduct}
          handleOpenEditProduct={vi.fn()}
          handleDeleteProduct={vi.fn()}
          handleMoveItemsToCategory={vi.fn()}
          onNavigateToCreateSale={vi.fn()}
          onNavigateToCreatePurchase={vi.fn()}
        />
      );
    });

    const addItemBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Add Item')
    );
    expect(addItemBtn).toBeDefined();

    await act(async () => {
      addItemBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(handleOpenAddProduct).toHaveBeenCalledWith('General');

    root.unmount();
    container.remove();
  });

  it('displays service items in category table and Move Items to Category modal and moves selected services', async () => {
    const handleMoveItemsToCategory = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <CategoryTabSection
          categories={[
            { id: 'cat-1', name: 'General' },
            { id: 'cat-2', name: 'Consulting' },
          ]}
          selectedCategoryId="cat-2"
          setSelectedCategoryId={vi.fn()}
          products={[{ id: 'p-1', name: 'COFFEE', categories: ['General'], qty: 4, salesPrice: 120, purchasePrice: 80 }]}
          services={[
            { id: 'srv-1', name: 'GST Filing', code: 'SRV-001', category: 'Services', categories: ['Services'], price: '₹ 500.00', sac: '998231' },
            { id: 'srv-2', name: 'Tax Advisory', code: 'SRV-002', category: 'Consulting', categories: ['Consulting'], price: '₹ 1500.00', sac: '998231' },
          ]}
          setCategoryForm={vi.fn()}
          setServiceForm={vi.fn()}
          setEditingItem={vi.fn()}
          setModalType={vi.fn()}
          dropdownOpenId={null}
          setDropdownOpenId={vi.fn()}
          handleDeleteCategory={vi.fn()}
          handleOpenAddProduct={vi.fn()}
          handleOpenEditProduct={vi.fn()}
          handleDeleteProduct={vi.fn()}
          handleDeleteService={vi.fn()}
          handleMoveItemsToCategory={handleMoveItemsToCategory}
          onNavigateToCreateSale={vi.fn()}
          onNavigateToCreatePurchase={vi.fn()}
        />
      );
    });

    // Service item belonging to Consulting renders in the category table
    expect(container.textContent).toContain('Tax Advisory');
    expect(container.textContent).toContain('Service');
    expect(container.textContent).toContain('SAC: 998231');

    // Open Move Items to Category modal
    const moveBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Move Items')
    );
    expect(moveBtn).toBeDefined();
    await act(async () => {
      moveBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    // Both products and non-matching service items appear cleanly in Move modal
    expect(container.textContent).toContain('COFFEE');
    expect(container.textContent).toContain('GST Filing');
    expect(container.textContent).toContain('₹ 500.00');

    // Select GST Filing service and submit Move
    const labels = Array.from(container.querySelectorAll('label'));
    const srvLabel = labels.find((l) => l.textContent.includes('GST Filing'));
    expect(srvLabel).toBeDefined();
    const checkbox = srvLabel.querySelector('input[type="checkbox"]');
    expect(checkbox).not.toBeNull();
    await act(async () => {
      checkbox.click();
    });

    const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Move Selected Items')
    );
    expect(confirmBtn).toBeDefined();
    await act(async () => {
      confirmBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(handleMoveItemsToCategory).toHaveBeenCalledWith(['srv-1'], 'Consulting');

    root.unmount();
    container.remove();
  });
});
