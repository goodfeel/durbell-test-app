'use client';

import { Box, Printer, X } from 'lucide-react';

type DocumentOrder = {
  order_no: string;
  customer_name: string;
  customer_phone: string;
  created_at: string;
  delivery_date: string | null;
  delivery_address: string;
  notes: string;
  status: 'pending_stock' | 'ready' | 'fulfilled' | 'cancelled';
  total_cents: number;
  items: { id: number; sku: string; name: string; unit: string; quantity: number; price_cents: number }[];
};

const money = (cents: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' }).format(cents / 100);
function displayDate(value: string | null) {
  if (!value) return 'ไม่ระบุ';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}
const statusLabel = { pending_stock: 'รอสต็อก', ready: 'พร้อมจัดสินค้า', fulfilled: 'จัดส่งแล้ว', cancelled: 'ยกเลิก' };

export default function OrderDocument({ order, onClose }: { order: DocumentOrder; onClose: () => void }) {
  return <div className="document-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="document-card">
      <div className="document-toolbar"><div><strong>ใบสั่งซื้อ {order.order_no}</strong><span>ตรวจสอบรายละเอียดก่อนพิมพ์</span></div><div><button className="secondary-button" onClick={() => window.print()}><Printer size={17} /> พิมพ์ใบสั่งซื้อ</button><button className="icon-button" onClick={onClose} aria-label="ปิด"><X size={20} /></button></div></div>
      <article className="order-document">
        <div className="document-title-row"><div className="document-brand"><span><Box size={22} /></span><div><strong>ORDER DESK</strong><small>ระบบจัดการค้าส่ง</small></div></div><div className="document-title"><h1>ใบสั่งซื้อ</h1><span>SALES ORDER</span></div></div>
        <div className="document-meta"><div><span>เลขที่เอกสาร</span><strong>{order.order_no}</strong></div><div><span>วันที่รับออเดอร์</span><strong>{displayDate(order.created_at)}</strong></div><div><span>วันที่ต้องการจัดส่ง</span><strong>{displayDate(order.delivery_date)}</strong></div><div><span>สถานะ</span><strong>{statusLabel[order.status]}</strong></div></div>
        <div className="document-customer"><span>ลูกค้า</span><h2>{order.customer_name}</h2><p>โทรศัพท์: {order.customer_phone || '-'}</p><p>ที่อยู่จัดส่ง: {order.delivery_address || '-'}</p></div>
        <table className="document-table"><thead><tr><th>ลำดับ</th><th>รหัสสินค้า</th><th>สินค้า</th><th>จำนวน</th><th>ราคา/หน่วย</th><th>รวม</th></tr></thead><tbody>{order.items.map((item, index) => <tr key={item.id}><td>{index + 1}</td><td>{item.sku}</td><td>{item.name}</td><td>{item.quantity} {item.unit}</td><td>{money(item.price_cents)}</td><td>{money(item.price_cents * item.quantity)}</td></tr>)}</tbody></table>
        <div className="document-total"><span>ยอดรวมทั้งหมด</span><strong>{money(order.total_cents)}</strong></div>
        <div className="document-notes"><strong>หมายเหตุ</strong><p>{order.notes || '-'}</p></div>
        <div className="document-signatures"><div>ผู้รับออเดอร์<br /><span>________________________</span></div><div>ผู้ตรวจสอบ<br /><span>________________________</span></div></div>
      </article>
    </div>
  </div>;
}
