import { Box, Button, Divider, Typography } from '@mui/material';
import PrintIcon from '@mui/icons-material/Print';
import DownloadIcon from '@mui/icons-material/Download';
import { useAppSelector } from '@/hooks/redux';
import { formatAmount } from '@/utils/currency';

export type ReceiptData = {
  id: string;
  receiptNumber: string;
  createdAt: string;
  store: { name: string; address?: string | null };
  cashier: { fullName: string };
  lines: {
    productName: string;
    variantLabel: string;
    quantity: number;
    unitPrice: number | string;
    lineTotal: number | string;
  }[];
  subtotal: number | string;
  discountAmount: number | string;
  taxAmount: number | string;
  totalAmount: number | string;
  payments: { method: string; amount: number | string }[];
};

type Props = {
  sale: ReceiptData;
  token: string | null;
  onClose?: () => void;
};

export function ReceiptView({ sale, token, onClose }: Props) {
  const { currencySymbol } = useAppSelector((s) => s.settings.settings);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    const res = await fetch(`/api/pos/sales/${sale.id}/receipt`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${sale.receiptNumber}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Box className="receipt-print" sx={{ p: 2, maxWidth: 360, mx: 'auto' }}>
      <Typography variant="h6" align="center" fontWeight={700}>
        {sale.store.name}
      </Typography>
      {sale.store.address && (
        <Typography variant="caption" align="center" display="block">
          {sale.store.address}
        </Typography>
      )}
      <Divider sx={{ my: 1 }} />
      <Typography variant="body2">Receipt: {sale.receiptNumber}</Typography>
      <Typography variant="body2">
        {new Date(sale.createdAt).toLocaleString()}
      </Typography>
      <Typography variant="body2">Cashier: {sale.cashier.fullName}</Typography>
      <Divider sx={{ my: 1 }} />
      {sale.lines.map((line, i) => (
        <Box key={i} sx={{ mb: 1 }}>
          <Typography variant="body2" fontWeight={600}>
            {line.productName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {line.variantLabel}
          </Typography>
          <Typography variant="body2">
            {line.quantity} × {formatAmount(line.unitPrice, currencySymbol)} ={' '}
            {formatAmount(line.lineTotal, currencySymbol)}
          </Typography>
        </Box>
      ))}
      <Divider sx={{ my: 1 }} />
      <Typography variant="body2">Subtotal: {formatAmount(sale.subtotal, currencySymbol)}</Typography>
      {Number(sale.discountAmount) > 0 && (
        <Typography variant="body2">
          Discount: -{formatAmount(sale.discountAmount, currencySymbol)}
        </Typography>
      )}
      <Typography variant="body2">Tax: {formatAmount(sale.taxAmount, currencySymbol)}</Typography>
      <Typography variant="h6" fontWeight={700}>
        Total: {formatAmount(sale.totalAmount, currencySymbol)}
      </Typography>
      <Divider sx={{ my: 1 }} />
      {sale.payments.map((p, i) => (
        <Typography key={i} variant="body2">
          {p.method.replace('_', ' ')}: {formatAmount(p.amount, currencySymbol)}
        </Typography>
      ))}
      <Typography variant="caption" align="center" display="block" sx={{ mt: 2 }}>
        Thank you for your purchase!
      </Typography>
      <Box sx={{ display: 'flex', gap: 1, mt: 2, '@media print': { display: 'none' } }}>
        <Button variant="outlined" startIcon={<PrintIcon />} onClick={handlePrint} fullWidth>
          Print
        </Button>
        <Button variant="contained" startIcon={<DownloadIcon />} onClick={handleDownloadPdf} fullWidth>
          PDF
        </Button>
        {onClose && (
          <Button onClick={onClose} fullWidth>
            Close
          </Button>
        )}
      </Box>
    </Box>
  );
}
