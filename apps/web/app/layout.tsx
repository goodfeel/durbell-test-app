import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Order Desk | ระบบรับออเดอร์ค้าส่ง',
  description: 'รับออเดอร์ ตรวจสต็อก และจัดทำใบหยิบสินค้า',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="th"><body>{children}</body></html>;
}
