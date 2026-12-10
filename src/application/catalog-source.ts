export interface RawPromptFile {
  readonly id: string;
  readonly filename: string;
  readonly rawContent: string;
}

export interface RawCatalogSourceData {
  readonly rawConfigJson: string;
  readonly promptFiles: readonly RawPromptFile[];
}

export interface CatalogSource {
  read(): Promise<RawCatalogSourceData>;
}
