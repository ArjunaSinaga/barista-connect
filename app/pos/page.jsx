"use client";

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Plus, Printer, X, CheckCircle, Clock, CreditCard, Banknote, Table, PlusCircle, MinusCircle } from 'lucide-react';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export default function PosPage() {
  const supabase = createClient(supabaseUrl, supabaseAnon);
  const [tables, setTables] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [activeTable, setActiveTable] = useState(null);
  const [order, setOrder] = useState([]);
  const [modal, setModal] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [receiptPrinted, setReceiptPrinted] = useState(false);

  const loadData = useCallback(async () => {
    const { data: t } = await supabase.from('tables').select('*').order('table_no');
    const { data: c } = await supabase.from('menu_categories').select('*').order('sort_order');
    const { data: i } = await supabase.from('menu_items').select('*').eq('is_available', true).order('sort_order');
    setTables(t || []);
    setCategories(c || []);
    setItems(i || []);
  }, [supabase]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  const itemsByCategory = {};
  items.forEach((it) => {
    if (!itemsByCategory[it.category_id]) itemsByCategory[it.category_id] = [];
    itemsByCategory[it.category_id].push(it);
  });

  const total = order.reduce((sum, oi) => sum + oi.price_cents * oi.qty, 0);

  function openTable(table) {
    setActiveTable(table);
    setOrder([]);
    setReceiptPrinted(false);
  }

  function addItem(menuItem) {
    const existing = order.find((oi) => oi.menu_item_id === menuItem.id);
    if (existing) {
      setOrder(order.map((oi) =>
        oi.menu_item_id === menuItem.id ? { ...oi, qty: oi.qty + 1 } : oi
      ));
    } else {
      setOrder([...order, { ...menuItem, qty: 1 }]);
    }
  }

  function removeItem(itemId) {
    setOrder(order.filter((oi) => oi.menu_item_id !== itemId));
  }

  function changeQty(itemId, delta) {
    setOrder(order.map((oi) => {
      if (oi.menu_item_id !== itemId) return oi;
      const newQty = oi.qty + delta;
      if (newQty <= 0) return null;
      return { ...oi, qty: newQty };
    }).filter(Boolean));
  }

  async function saveOrder() {
    if (!activeTable || order.length === 0) return;
    const { data: { user } } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from('orders')
      .insert({
        table_id: activeTable.id,
        owner_id: user?.id,
        status: 'pending',
        total_cents: total,
        paid_cents: 0,
      })
      .select()
      .single();
    if (error) {
      alert('Gagal menyimpan pesanan: ' + error.message);
      return;
    }
    await supabase.from('order_items').insert(
      order.map((oi) => ({
        order_id: data.id,
        menu_item_id: oi.menu_item_id,
        qty: oi.qty,
        price_cents: oi.price_cents,
        notes: oi.notes || '',
      }))
    );
    setReceiptPrinted(false);
    alert('Pesanan tersimpan. No order: ' + data.id.slice(-6));
  }

  async function markPaid() {
    if (!activeTable) return;
    const { data: orders } = await supabase
      .from('orders')
      .select('id, total_cents, paid_cents, status')
      .eq('table_id', activeTable.id)
      .eq('status', 'pending');
    if (!orders || orders.length === 0) return;
    const orderId = orders[0].id;
    await supabase
      .from('orders')
      .update({ status: 'paid', paid_cents: orders[0].total_cents })
      .eq('id', orderId);
    setReceiptPrinted(true);
    setModal(null);
    alert('Pesanan telah dibayar.');
  }

  function printReceipt() {
    if (!activeTable) return;
    setReceiptPrinted(true);
    window.print();
  }

  return (
    <div className="min-h-screen bg-[#f0f4f8] p-4 md:p-8">
      <header className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-[#1a1a1a] leading-tight">KasPOS</h1>
          <p className="text-lg text-[#555]">Sistem kasir kafe — untuk semua usia</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={printReceipt}
            disabled={receiptPrinted || order.length === 0}
            className="flex items-center gap-2 px-6 py-4 bg-[#1a1a1a] text-white text-xl font-semibold rounded-xl disabled:opacity-50 disabled:cursor-not-allowed min-h-[64px]"
          >
            <Printer className="w-7 h-7" /> Cetak Struk
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-[calc(100vh-200px)]">
        {/* Left: Tables */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-[#1a1a1a] p-4 rounded-xl text-white">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Table className="w-6 h-6" /> Meja
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {tables.map((t) => {
              const hasOrder = order.length > 0 && activeTable?.id === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => openTable(t)}
                  disabled={activeTable && activeTable.id !== t.id && order.length > 0}
                  className={`min-h-[72px] rounded-xl font-bold text-xl flex flex-col items-center justify-center gap-1 border-4 shadow-md transition-all
                    ${activeTable?.id === t.id
                      ? 'bg-[#2563eb] text-white border-[#2563eb]'
                      : hasOrder
                      ? 'bg-[#dc2626] text-white border-[#dc2626]'
                      : 'bg-white text-[#1a1a1a] border-[#cbd5e1] hover:bg-[#e2e8f0]'}`}
                >
                  <span className="text-sm opacity-80">Meja</span>
                  <span className="font-extrabold">{t.table_no}</span>
                </button>
              );
            })}
          </div>
          {tables.length === 0 && (
            <div className="bg-white p-6 rounded-xl border border-[#cbd5e1] text-center text-[#666]">
              Belum ada meja. Tambahkan di pengaturan.
            </div>
          )}
        </div>

        {/* Center: Menu + Order */}
        <div className="lg:col-span-6 flex flex-col gap-4">
          <div className="bg-[#1a1a1a] p-4 rounded-xl text-white flex items-center gap-3">
            <h2 className="text-xl font-semibold">Menu</h2>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setModal(m => m === 'category' ? null : 'category')}
                  className={`px-5 py-3 rounded-xl font-bold text-lg whitespace-nowrap transition-colors
                    ${modal === 'category' ? 'bg-[#2563eb] text-white' : 'bg-[#4b5563] text-white'}`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 bg-white rounded-xl border border-[#cbd5e1] grid grid-cols-2 gap-4">
            {categories.map((cat) => {
              const catItems = itemsByCategory[cat.id] || [];
              return (
                <div key={cat.id} className="col-span-2">
                  <h3 className="text-lg font-bold text-[#1a1a1a] mb-3 border-b-2 border-[#e2e8f0] pb-1">{cat.name}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {catItems.map((item) => (
                      <button
                        key={item.id}
                        onClick={() => addItem(item)}
                        className={`min-h-[96px] rounded-xl p-4 flex flex-col items-center justify-center border-2 shadow-md transition-all text-center
                          ${order.find((oi) => oi.menu_item_id === item.id)
                            ? 'bg-[#dbeafe] border-[#2563eb] text-[#1a1a1a]'
                            : 'bg-white border-[#cbd5e1] text-[#1a1a1a] hover:bg-[#f8fafc]'}`}
                      >
                        <span className="text-2xl mb-1">{item.name.length > 14 ? item.name.slice(0, 14) + '…' : item.name}</span>
                        <span className="text-lg font-bold text-[#15803d]">Rp {(item.price_cents / 100).toLocaleString('id-ID')}</span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
            {categories.length === 0 && (
              <div className="col-span-2 text-center py-20 text-[#666] text-lg">
                Belum ada menu. Tambahkan menu dulu.
              </div>
            )}
          </div>
        </div>

        {/* Right: Order summary */}
        <div className="lg:col-span-3">
          <div className="bg-[#1a1a1a] p-4 rounded-xl text-white mb-4">
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Clock className="w-6 h-6" /> Pesanan
            </h2>
          </div>

          <div className="flex-1 bg-white rounded-xl border border-[#cbd5e1] p-4 overflow-y-auto">
            {order.length === 0 ? (
              <div className="text-center py-20 text-[#666] text-lg">
                Pilih meja, lalu pilih menu
              </div>
            ) : (
              <div className="space-y-3">
                {order.map((oi) => (
                  <div key={oi.id || oi.menu_item_id} className="flex items-center justify-between gap-3 p-3 border border-[#e2e8f0] rounded-xl bg-[#f8fafc]">
                    <div className="flex-1">
                      <div className="font-bold text-xl text-[#1a1a1a]">{oi.name}</div>
                      <div className="text-sm text-[#666]">Rp {(oi.price_cents / 100).toLocaleString('id-ID')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => changeQty(oi.menu_item_id, -1)}
                        className="w-12 h-12 rounded-lg bg-[#fee2e2] text-[#dc2626] text-2xl font-bold flex items-center justify-center"
                      >
                        <MinusCircle className="w-5 h-5" />
                      </button>
                      <span className="w-8 text-center font-bold text-lg text-[#1a1a1a]">{oi.qty}</span>
                      <button
                        onClick={() => changeQty(oi.menu_item_id, 1)}
                        className="w-12 h-12 rounded-lg bg-[#dcfce7] text-[#15803d] text-2xl font-bold flex items-center justify-center"
                      >
                        <PlusCircle className="w-5 h-5" />
                      </button>
                    </div>
                    <button
                      onClick={() => removeItem(oi.menu_item_id)}
                      className="text-[#dc2626] hover:bg-[#fee2e2] p-2 rounded-lg"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                ))}
                <div className="border-t-2 border-[#1a1a1a] pt-4 mt-2">
                  <div className="flex justify-between text-2xl font-bold text-[#1a1a1a] mb-1">
                    <span>Total</span>
                    <span>Rp {(total / 100).toLocaleString('id-ID')}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 space-y-3">
            <button
              onClick={saveOrder}
              disabled={!activeTable || order.length === 0}
              className={`w-full min-h-[72px] rounded-xl font-bold text-xl flex items-center justify-center gap-2 transition-all
                ${!activeTable || order.length === 0
                  ? 'bg-[#cbd5e1] text-[#666] cursor-not-allowed'
                  : 'bg-[#15803d] text-white shadow-lg hover:bg-[#166534]'}`}
            >
              <Plus className="w-6 h-6" /> Simpan Pesanan
            </button>

            <button
              onClick={() => setModal('payment')}
              disabled={order.length === 0}
              className={`w-full min-h-[72px] rounded-xl font-bold text-xl flex items-center justify-center gap-2 transition-all
                ${order.length === 0
                  ? 'bg-[#cbd5e1] text-[#666] cursor-not-allowed'
                  : 'bg-[#2563eb] text-white shadow-lg hover:bg-[#1d4ed8]'}`}
            >
              <CreditCard className="w-6 h-6" /> Bayar
            </button>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {modal === 'payment' && (
        <div className="fixed inset-0 z-50 bg-[#000]/60 flex items-center justify-center p-4 backdrop-blur-sm" onClick={() => setModal(null)}>
          <div
            className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl border border-[#cbd5e1]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-[#1a1a1a]">Pembayaran</h2>
              <button onClick={() => setModal(null)} className="text-[#666] hover:text-[#1a1a1a]">
                <X className="w-7 h-7" />
              </button>
            </div>

            <div className="mb-6">
              <div className="text-lg font-bold text-[#1a1a1a] mb-2">Total</div>
              <div className="text-3xl font-black text-[#15803d]">Rp {(total / 100).toLocaleString('id-ID')}</div>
            </div>

            <div className="space-y-3 mb-8">
              <label className="text-lg font-semibold text-[#1a1a1a] block mb-2">Metode pembayaran</label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  onClick={() => setPaymentMethod('cash')}
                  className={`min-h-[64px] rounded-xl p-4 flex flex-col items-center justify-center border-4 shadow-md text-center transition-all
                    ${paymentMethod === 'cash'
                      ? 'bg-[#dcfce7] border-[#15803d] text-[#15803d]'
                      : 'bg-white border-[#cbd5e1] text-[#666] hover:bg-[#f8fafc]'}`}
                >
                  <Banknote className="w-8 h-8 mb-2" /> Tunai
                </button>
                <button
                  onClick={() => setPaymentMethod('card')}
                  className={`min-h-[64px] rounded-xl p-4 flex flex-col items-center justify-center border-4 shadow-md text-center transition-all
                    ${paymentMethod === 'card'
                      ? 'bg-[#dbeafe] border-[#2563eb] text-[#2563eb]'
                      : 'bg-white border-[#cbd5e1] text-[#666] hover:bg-[#f8fafc]'}`}
                >
                  <CreditCard className="w-8 h-8 mb-2" /> Kartu
                </button>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setModal(null)}
                className="flex-1 min-h-[64px] rounded-xl font-bold text-xl bg-[#cbd5e1] text-[#1a1a1a]"
              >
                Batal
              </button>
              <button
                onClick={markPaid}
                className="flex-1 min-h-[64px] rounded-xl font-bold text-xl bg-[#1a1a1a] text-white"
              >
                <CheckCircle className="w-6 h-6 mr-2" /> Konfirmasi Bayar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Print View */}
      {receiptPrinted && order.length > 0 && (
        <div className="fixed inset-0 z-50 bg-white flex items-center justify-center p-4" onClick={() => setReceiptPrinted(false)}>
          <div className="bg-white border-4 border-[#1a1a1a] rounded-xl p-6 max-w-md w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="text-center mb-6">
              <h1 className="text-2xl font-black text-[#1a1a1a]">KASPOS</h1>
              <p className="text-[#666] text-lg">Struk Pembayaran</p>
            </div>
            <div className="space-y-3 text-lg">
              <div className="border-b border-[#e2e8f0] pb-2"></div>
              {order.map((oi) => (
                <div key={oi.menu_item_id} className="flex justify-between">
                  <span className="text-[#1a1a1a]">{oi.name}</span>
                  <span className="font-bold">Rp {(oi.price_cents / 100).toLocaleString('id-ID')}</span>
                </div>
              ))}
              <div className="border-t-2 border-[#1a1a1a] pt-3 mt-2 flex justify-between text-2xl font-black">
                <span>TOTAL</span>
                <span>Rp {(total / 100).toLocaleString('id-ID')}</span>
              </div>
            </div>
            <div className="mt-6 text-center text-[#666] text-sm">
              Terima kasih telah berkunjung<br />
              Semoga harimu menyenangkan
            </div>
          </div>
        </div>
      )}
    </div>
  );
}