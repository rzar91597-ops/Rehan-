import React from 'react';
import {
  Building2,
  Calculator,
  FileText,
  Image as ImageIcon,
  Package,
  PenTool,
  QrCode,
  TrendingUp,
  Users,
} from 'lucide-react';
import { SitesAndBillsTab } from './contractor/SitesAndBillsTab';
import { HazriTab } from './contractor/HazriTab';
import { CalcAndDesignTab } from './contractor/CalcAndDesignTab';
import { QuotesAndDuesTab } from './contractor/QuotesAndDuesTab';
import { PnlAndDprTab } from './contractor/PnlAndDprTab';
import { StockAndThekaTab } from './contractor/StockAndThekaTab';
import { PhotosAndSnagsTab } from './contractor/PhotosAndSnagsTab';
import { SketchAndDocsTab } from './contractor/SketchAndDocsTab';
import { VisitingCardPanel } from './contractor/VisitingCardPanel';
import { GreetingMakerPanel } from './contractor/GreetingMakerPanel';
import type {
  ContractorBusinessProfile,
  ContractorDueItem,
  ContractorQuotation,
  ContractorSite,
  ContractorSubTab,
  ContractorWorker,
  DailyWorkReportItem,
  ExpenseType,
  HazriRecord,
  HazriStatus,
  LocationSnapshot,
  MaterialStockItem,
  MeasurementNote,
  QuotationLineItem,
  SiteExpenseItem,
  SitePhotoItem,
  SnagItem,
  SubContractItem,
} from '../types/assistant';

interface ContractorViewProps {
  activeSubTab: ContractorSubTab;
  onSubTabChange: (tab: ContractorSubTab) => void;
  currentLocation?: LocationSnapshot | null;
  sites: ContractorSite[];
  siteExpenses: SiteExpenseItem[];
  onAddSite: (site: Omit<ContractorSite, 'id' | 'createdAt'>) => void;
  onUpdateSite: (id: string, patch: Partial<ContractorSite>) => void;
  onDeleteSite: (id: string) => void;
  onAddSiteExpense: (exp: Omit<SiteExpenseItem, 'id' | 'createdAt'>) => void;
  onDeleteSiteExpense: (id: string) => void;
  onAddExpenseToHisab: (entry: {
    amount: number;
    type: ExpenseType;
    category: string;
    note: string;
    dateIso: string;
  }) => void;
  workers: ContractorWorker[];
  hazriRecords: HazriRecord[];
  onAddWorker: (worker: Omit<ContractorWorker, 'id' | 'createdAt'>) => void;
  onDeleteWorker: (id: string) => void;
  onUpsertHazri: (record: {
    workerId: string;
    dateIso: string;
    status: HazriStatus;
    advance: number;
    siteId?: string;
    note?: string;
  }) => void;
  businessProfile: ContractorBusinessProfile;
  onSaveBusinessProfile: (next: ContractorBusinessProfile) => void;
  draftQuoteItems: QuotationLineItem[];
  onChangeDraftQuoteItems: (next: QuotationLineItem[]) => void;
  quotations: ContractorQuotation[];
  onSaveQuotation: (quote: ContractorQuotation) => void;
  onDeleteQuotation: (id: string) => void;
  measurements: MeasurementNote[];
  onAddMeasurement: (item: Omit<MeasurementNote, 'id' | 'createdAt'>) => void;
  onDeleteMeasurement: (id: string) => void;
  dues: ContractorDueItem[];
  onAddDue: (item: Omit<ContractorDueItem, 'id' | 'createdAt'>) => void;
  onUpdateDue: (id: string, patch: Partial<ContractorDueItem>) => void;
  onDeleteDue: (id: string) => void;
  dailyReports: DailyWorkReportItem[];
  onAddDailyReport: (item: Omit<DailyWorkReportItem, 'id' | 'createdAt'>) => void;
  onDeleteDailyReport: (id: string) => void;
  stockItems: MaterialStockItem[];
  onAddStock: (item: Omit<MaterialStockItem, 'id' | 'updatedAt'>) => void;
  onUpdateStockQty: (id: string, nextQty: number) => void;
  onDeleteStock: (id: string) => void;
  subContracts: SubContractItem[];
  onAddSubContract: (item: Omit<SubContractItem, 'id' | 'createdAt'>) => void;
  onUpdateSubContract: (id: string, patch: Partial<SubContractItem>) => void;
  onDeleteSubContract: (id: string) => void;
  sitePhotos: SitePhotoItem[];
  onAddSitePhoto: (item: Omit<SitePhotoItem, 'id' | 'createdAt'>) => void;
  onDeleteSitePhoto: (id: string) => void;
  snags: SnagItem[];
  onAddSnag: (item: Omit<SnagItem, 'id' | 'createdAt'>) => void;
  onToggleSnag: (id: string) => void;
  onDeleteSnag: (id: string) => void;
}

export function ContractorView(props: ContractorViewProps) {
  const tabs: { id: ContractorSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'sites', label: 'Sites & Bills', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'hazri', label: 'Hazri & Wages', icon: <Users className="h-3.5 w-3.5" /> },
    { id: 'calc', label: 'Calc & Design', icon: <Calculator className="h-3.5 w-3.5" /> },
    { id: 'quotes', label: 'Quotes & Dues', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'pnl', label: 'P&L & DPR', icon: <TrendingUp className="h-3.5 w-3.5" /> },
    { id: 'stock', label: 'Stock & Theka', icon: <Package className="h-3.5 w-3.5" /> },
    { id: 'photos', label: 'Photos & Snags', icon: <ImageIcon className="h-3.5 w-3.5" /> },
    { id: 'sketch', label: 'Sketch & Legal', icon: <PenTool className="h-3.5 w-3.5" /> },
    { id: 'brand', label: 'QR Card & Posters', icon: <QrCode className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 py-4 pb-24 sm:px-6">
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200/70 bg-slate-100/80 p-1 dark:border-sky-500/20 dark:bg-[#0B1220]/90">
        {tabs.map((tab) => {
          const active = props.activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => props.onSubTabChange(tab.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {props.activeSubTab === 'sites' && (
        <SitesAndBillsTab
          sites={props.sites}
          siteExpenses={props.siteExpenses}
          businessProfile={props.businessProfile}
          workers={props.workers}
          hazriRecords={props.hazriRecords}
          dailyReports={props.dailyReports}
          sitePhotos={props.sitePhotos}
          snags={props.snags}
          currentLocation={props.currentLocation}
          onAddSite={props.onAddSite}
          onUpdateSite={props.onUpdateSite}
          onDeleteSite={props.onDeleteSite}
          onAddSiteExpense={props.onAddSiteExpense}
          onDeleteSiteExpense={props.onDeleteSiteExpense}
          onAddStock={props.onAddStock}
          onAddExpenseToHisab={props.onAddExpenseToHisab}
        />
      )}

      {props.activeSubTab === 'hazri' && (
        <HazriTab
          sites={props.sites}
          workers={props.workers}
          hazriRecords={props.hazriRecords}
          onAddWorker={props.onAddWorker}
          onDeleteWorker={props.onDeleteWorker}
          onUpsertHazri={props.onUpsertHazri}
        />
      )}

      {props.activeSubTab === 'calc' && (
        <CalcAndDesignTab
          onAddEstimateToQuote={(item) => {
            props.onChangeDraftQuoteItems([
              ...props.draftQuoteItems,
              {
                ...item,
                id: `qi_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              },
            ]);
          }}
        />
      )}

      {props.activeSubTab === 'quotes' && (
        <QuotesAndDuesTab
          sites={props.sites}
          businessProfile={props.businessProfile}
          onSaveBusinessProfile={props.onSaveBusinessProfile}
          draftItems={props.draftQuoteItems}
          onChangeDraftItems={props.onChangeDraftQuoteItems}
          quotations={props.quotations}
          onSaveQuotation={props.onSaveQuotation}
          onDeleteQuotation={props.onDeleteQuotation}
          measurements={props.measurements}
          onAddMeasurement={props.onAddMeasurement}
          onDeleteMeasurement={props.onDeleteMeasurement}
          dues={props.dues}
          onAddDue={props.onAddDue}
          onUpdateDue={props.onUpdateDue}
          onDeleteDue={props.onDeleteDue}
        />
      )}

      {props.activeSubTab === 'pnl' && (
        <PnlAndDprTab
          sites={props.sites}
          siteExpenses={props.siteExpenses}
          workers={props.workers}
          hazriRecords={props.hazriRecords}
          subContracts={props.subContracts}
          dailyReports={props.dailyReports}
          onAddDailyReport={props.onAddDailyReport}
          onDeleteDailyReport={props.onDeleteDailyReport}
        />
      )}

      {props.activeSubTab === 'stock' && (
        <StockAndThekaTab
          sites={props.sites}
          stockItems={props.stockItems}
          onAddStock={props.onAddStock}
          onUpdateStockQty={props.onUpdateStockQty}
          onDeleteStock={props.onDeleteStock}
          subContracts={props.subContracts}
          onAddSubContract={props.onAddSubContract}
          onUpdateSubContract={props.onUpdateSubContract}
          onDeleteSubContract={props.onDeleteSubContract}
        />
      )}

      {props.activeSubTab === 'photos' && (
        <PhotosAndSnagsTab
          sites={props.sites}
          photos={props.sitePhotos}
          onAddPhoto={props.onAddSitePhoto}
          onDeletePhoto={props.onDeleteSitePhoto}
          snags={props.snags}
          onAddSnag={props.onAddSnag}
          onToggleSnag={props.onToggleSnag}
          onDeleteSnag={props.onDeleteSnag}
        />
      )}

      {props.activeSubTab === 'sketch' && (
        <SketchAndDocsTab
          sites={props.sites}
          businessProfile={props.businessProfile}
        />
      )}

      {props.activeSubTab === 'brand' && (
        <div className="space-y-4">
          <VisitingCardPanel businessProfile={props.businessProfile} />
          <GreetingMakerPanel businessProfile={props.businessProfile} />
        </div>
      )}
    </div>
  );
}
