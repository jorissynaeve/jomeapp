import type { CardFormat } from "../core/cards";

export interface ScannerProps {
  /** Wordt één keer aangeroepen met de gelezen waarde en het herkende type. */
  onResult: (text: string, format: CardFormat) => void;
  onCancel: () => void;
}
