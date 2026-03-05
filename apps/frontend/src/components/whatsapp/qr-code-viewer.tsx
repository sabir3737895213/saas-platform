import { QrCode, Loader2 } from "lucide-react";

interface QRCodeViewerProps {
  isConnecting: boolean;
  qrData?: string | null;
}

export function QRCodeViewer({ isConnecting, qrData }: QRCodeViewerProps) {
  if (!isConnecting) return null;

  return (
    <div
      className="flex flex-col items-center py-8 gap-4 border rounded-xl bg-muted/20"
      data-testid="qr-code-viewer"
    >
      {qrData ? (
        <img
          src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrData)}`}
          alt="WhatsApp QR code"
          className="w-48 h-48 rounded-lg"
          data-testid="img-qr-code"
        />
      ) : (
        <QrCode className="w-12 h-12 text-muted-foreground" />
      )}
      <div className="text-center">
        <p className="font-medium text-sm">
          {qrData ? "Scan with WhatsApp" : "QR Code pending"}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {qrData
            ? "Open WhatsApp → Linked Devices → Link a Device"
            : "In production, a QR code would appear here to scan with your phone"}
        </p>
      </div>
      <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
    </div>
  );
}
