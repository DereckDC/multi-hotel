import {ClubDesk} from "./ClubDesk";
import {HotelGuides} from "./Guide";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Hotel, Room, User, Reservation, RoomStatus, UserRole, Review, RoomPriceVariation, IcalFeed, ExternalBlock, AdminTab } from '../types';
import { RoomReservationCalendar } from './RoomReservationCalendar';
import IcalSyncModal from './IcalSyncModal';
import { StepPanel, StepIndicator, StepActions, useFormStepper } from './FormStepper';
import DashboardView from './DashboardView';
import { RENTAL_MIN_CHOICES, formatRentalMonths, getRentalMinMonths } from '../utils/rental';
import { fetchPropertyDetails } from '../supabase';
import { imageFolder, importImageFromUrl, isStoredInRoomia, isVideoLink, onImageError, storeImagesOf, uploadImageFile } from '../utils/images';
import { notify } from '../utils/notify';
import { friendlyError } from '../utils/errors';
import InvoicePDF from './InvoicePDF';
import FacturacionView from './FacturacionView';
import { useSriModulo } from '../utils/useSriModulo';
import PlanView from './PlanView';
import SubscriptionsView from './SubscriptionsView';
import { fetchMySubscription } from '../utils/subscriptions';
import { canOperate, daysLeft, effectiveStatus, type EffectiveStatus } from '../utils/plans';
import { ownedHotelIds, propertyLimit } from '../utils/properties';
import { buildTableReport } from '../utils/reportPdf';
import { savePdfNative } from '../utils/nativeFiles';
import { isNativeApp } from '../utils/platform';
import EmojiPicker from 'emoji-picker-react';
import { ECUADOR_PROVINCES, getProvincesList, getCitiesForProvince, getParroquiasForCity } from '../data/ecuador';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, AreaChart, Area } from 'recharts';
import { Plus, Edit3, Trash2, Shield, Users, HotelIcon, List, LayoutDashboard, Calendar, DollarSign, Percent, TrendingUp, AlertCircle, MapPin, EyeOff, ClipboardList, ToggleLeft, ToggleRight, Check, X, Upload, Download, Database, Copy, Key, Building, Home, Star, Wrench, ChevronDown } from 'lucide-react';
import { Button, Modal, SelectPicker, Badge, PropertySwitcher } from './ui';

// Aviso común de la plataforma: el tipo se toma del emoji inicial (✅ ⚠️) y el emoji no se muestra
const notifyToast = (msg: string) => notify.auto(msg);

export function getMapEmbedUrl(ubicacion: string, googleMapsUrl?: string): string {
  const cleanUrl = googleMapsUrl ? googleMapsUrl.trim() : '';
  const cleanUbicacion = ubicacion ? ubicacion.trim() : '';

  if (!cleanUrl && !cleanUbicacion) return '';

  // 1. If googleMapsUrl was provided in the creation form, prioritize it directly
  if (cleanUrl) {
    // A. Full iframe snippet <iframe src="...">
    if (cleanUrl.includes('<iframe')) {
      const match = cleanUrl.match(/src=["']([^"']+)["']/i);
      if (match && match[1]) {
        return match[1];
      }
    }

    // B. Direct Google Maps Embed URL
    if (cleanUrl.includes('google.com/maps/embed') || cleanUrl.includes('google.com/maps/p/')) {
      return cleanUrl;
    }

    // C. Coordinates inside the URL (e.g. @-0.18065,-78.46783 or ?q=-0.18065,-78.4678)
    const coordsMatch = cleanUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || cleanUrl.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (coordsMatch && coordsMatch[1] && coordsMatch[2]) {
      return `https://maps.google.com/maps?q=${coordsMatch[1]},${coordsMatch[2]}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
    }

    // D. Any other Google Maps URL/shortlink (maps.app.goo.gl, goo.gl/maps, place link)
    return `https://maps.google.com/maps?q=${encodeURIComponent(cleanUrl)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  }

  // 2. Fallback to physical address query if no googleMapsUrl was uploaded
  if (cleanUbicacion) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(cleanUbicacion)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  }

  return '';
}

interface AdminViewProps {
  hotels: Hotel[];
  rooms: Room[];
  users: User[];
  reservations: Reservation[];
  logs: any[];
  activeUser: User;
  onSaveHotel: (hotel: Hotel) => void;
  onDeleteHotel: (hotelId: string) => void;
  onSaveRoom: (room: Room) => void;
  onDeleteRoom: (roomId: string) => void;
  onUpdateUserRole: (userId: string, role: UserRole) => void;
  onUpdateUserHotel: (userId: string, hotelId: string | undefined) => void;
  onUpdateUserHotels?: (userId: string, hotelIds: string[]) => void;
  /** Cambia la propiedad activa del anfitrión (varias propiedades) */
  onChangeActiveHotel?: (hotelId: string) => void;
  onToggleUserStatus: (userId: string) => void;
  statistics: any;
  onUpdateRoomStatus?: (roomId: string, status: RoomStatus, staffName?: string, staffRole?: string, changeMessage?: string) => void;
  onUpdateReservationStatus?: (resId: string, status: any, staffName?: string, staffRole?: string, changeMessage?: string) => void;
  onSyncAllToSupabase?: () => Promise<{
    success: boolean;
    details: {
      hotels: { count: number; error?: string };
      rooms: { count: number; error?: string };
      users: { count: number; error?: string };
      reservations: { count: number; error?: string };
      logs: { count: number; error?: string };
    };
  }>;
  onChangeUserPassword?: (userId: string, newPass: string, changedByAdmin?: boolean) => Promise<{ success: boolean; error?: string }>;
  reviews?: Review[];
  roomPriceVariations?: RoomPriceVariation[];
  onSaveRoomPriceVariation?: (v: RoomPriceVariation) => void;
  onDeleteRoomPriceVariation?: (id: string) => void;
  adminTab?: AdminTab;
  onAdminTabChange?: (tab: AdminTab) => void;
  icalFeeds?: IcalFeed[];
  externalBlocks?: ExternalBlock[];
  onRefreshIcal?: () => void | Promise<void>;
  onAddLog?: (action: string, details: string) => void;
}

const STEPS_HOTEL = [{ label: 'Datos básicos' }, { label: 'Contacto y medios' }, { label: 'Servicios y políticas' }];
const STEPS_PROP = [{ label: 'Tipo y detalles' }, { label: 'Propietario y ubicación' }, { label: 'Servicios y políticas' }];
const STEPS_ROOM = [{ label: 'Datos básicos' }, { label: 'Tarifa y capacidad' }, { label: 'Servicios y medios' }];

export default function AdminView({
  hotels,
  rooms,
  users,
  reservations,
  logs,
  activeUser,
  onSaveHotel,
  onDeleteHotel,
  onSaveRoom,
  onDeleteRoom,
  onUpdateUserRole,
  onUpdateUserHotel,
  onUpdateUserHotels,
  onChangeActiveHotel,
  onToggleUserStatus,
  statistics,
  onUpdateRoomStatus,
  onUpdateReservationStatus,
  onSyncAllToSupabase,
  onChangeUserPassword,
  reviews = [],
  roomPriceVariations = [],
  onSaveRoomPriceVariation,
  onDeleteRoomPriceVariation,
  adminTab: propAdminTab,
  onAdminTabChange,
  icalFeeds = [],
  externalBlocks = [],
  onRefreshIcal,
  onAddLog
}: AdminViewProps) {
  // Navigation tabs within Admin: 'dashboard' | 'hotels' | 'rooms' | 'users' | 'logs' | 'reservations' | 'refunds' | 'incidents'
  const [localAdminTab, setLocalAdminTab] = useState<AdminTab>('dashboard');
  const adminTab = propAdminTab !== undefined ? propAdminTab : localAdminTab;
  const setAdminTab = (tab: AdminTab) => {
    if (onAdminTabChange) {
      onAdminTabChange(tab);
    } else {
      setLocalAdminTab(tab);
    }
  };
  const [superAdminSelectedHotelId, setSuperAdminSelectedHotelId] = useState<string>('all');
  const [frequentClientsTab, setFrequentClientsTab] = useState<'cards' | 'table'>('cards');

  // RBAC Access Control checking
  const isSuper = activeUser.rol === 'super_admin';
  // Facturación SRI: solo con el módulo pagado y vigente en el plan del anfitrión
  const sriModulo = useSriModulo(activeUser);
  const myHotelId = activeUser.hotelId || '';

  // Calendarios iCal (Airbnb / Booking): lo gestiona el super admin o el admin de ese hotel.
  // La base de datos aplica la misma regla; esto solo evita mostrar botones que no funcionarían.
  const canManageIcal = (hotelId: string) => isSuper || (activeUser.rol === 'hotel_admin' && activeUser.hotelId === hotelId);
  const [icalTarget, setIcalTarget] = useState<{ hotel: Hotel; room: Room | null } | null>(null);

  const renderIcalStatus = (hotelId: string, roomId: string | null) => {
    const unitFeeds = icalFeeds.filter(f => f.hotelId === hotelId && f.roomId === roomId);
    if (unitFeeds.length === 0) return null;
    const hasError = unitFeeds.some(f => f.importUrl && f.lastStatus === 'error');
    return (
      <span
        className={`inline-block w-2 h-2 rounded-full ${hasError ? 'bg-danger-500' : 'bg-success-500'}`}
        title={hasError ? 'Hay un error de sincronización' : `${unitFeeds.length} plataforma(s) conectada(s)`}
      />
    );
  };

  // Limit access vectors
  const allowedHotels = isSuper 
    ? hotels 
    : hotels.filter(h => h.id === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(h.id)));

  const allowedOnlyHotels = allowedHotels.filter(h => h.tipoEstablecimiento === 'hotel' || !h.tipoEstablecimiento);
  const allowedOnlyProperties = allowedHotels.filter(h => h.tipoEstablecimiento === 'casa' || h.tipoEstablecimiento === 'departamento');

  const allowedRooms = (isSuper || allowedHotels.length > 1)
    ? (superAdminSelectedHotelId === 'all' 
        ? (isSuper ? rooms : rooms.filter(r => allowedHotels.some(ah => ah.id === r.hotelId)))
        : rooms.filter(r => r.hotelId === superAdminSelectedHotelId))
    : rooms.filter(r => r.hotelId === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(r.hotelId)));

  const allowedReservations = isSuper 
    ? reservations 
    : reservations.filter(res => res.hotelId === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(res.hotelId)));

  const allowedUsers = isSuper
    ? users
    : users.filter(u => {
        if (u.id === activeUser.id) return true;
        if (u.hotelId === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(u.hotelId || ''))) return true;
        // Include guests with reservations in my hotels
        const isGuestOfMine = reservations.some(res => 
          (res.hotelId === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(res.hotelId))) 
          && res.guestId === u.id
        );
        return isGuestOfMine;
      });

  // Allowed logs for non super-admins are filtered to those mentioning their hotel name or room ID, or created by their receptionist
  const allowedLogs = isSuper
    ? logs
    : logs.filter(log => {
        const myHotelObj = hotels.find(h => h.id === myHotelId);
        const myHotelName = myHotelObj ? myHotelObj.nombre.toLowerCase() : '';
        const detailsLower = (log.detalles || '').toLowerCase();
        const userObj = users.find(u => `${u.nombre} ${u.apellido}` === log.user);
        
        return (
          log.user.includes(activeUser.nombre) ||
          detailsLower.includes(myHotelId.toLowerCase()) ||
          (myHotelName && detailsLower.includes(myHotelName)) ||
          (userObj && userObj.hotelId === myHotelId)
        );
      });

  // Filter dashboard by single hotel
  const [dashboardHotelFilter, setDashboardHotelFilter] = useState(
    (isSuper || allowedHotels.length > 1) ? '' : myHotelId
  );

  // States for date range filtering in administrative analytics
  const [dashboardStartDate, setDashboardStartDate] = useState("");
  const [dashboardEndDate, setDashboardEndDate] = useState("");

  // CRUD Hotel State
  const [editingHotel, setEditingHotel] = useState<Hotel | null>(null);
  const [showHotelModal, setShowHotelModal] = useState(false);
  const [newGeneralServiceText, setNewGeneralServiceText] = useState("");
  const [newHotelPolicyText, setNewHotelPolicyText] = useState("");
  const [newPropertyPolicyText, setNewPropertyPolicyText] = useState("");
  const [newPropertyServiceText, setNewPropertyServiceText] = useState("");

  // CRUD Property State
  const [adminRoomSortOrder, setAdminRoomSortOrder] = useState<'asc' | 'desc' | ''>('');
  const [editingProperty, setEditingProperty] = useState<Hotel | null>(null);
  const [showPropertyModal, setShowPropertyModal] = useState(false);
  const [newServiceForm, setNewServiceForm] = useState<{
    id: string;
    nombre: string;
    precio: number;
    descripcion: string;
    estado: 'activo' | 'inactivo';
    emoji: string;
    tipoCobro: 'por_estadia' | 'por_dia';
  }>({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo', emoji: '', tipoCobro: 'por_estadia' });

  const [showEmojiPickerHotel, setShowEmojiPickerHotel] = useState(false);
  const [showEmojiPickerProperty, setShowEmojiPickerProperty] = useState(false);

  const [generalServiceEmoji, setGeneralServiceEmoji] = useState('✨');
  const [showEmojiPickerGeneral, setShowEmojiPickerGeneral] = useState(false);

  const [hotelPolicyEmoji, setHotelPolicyEmoji] = useState('📋');
  const [showEmojiPickerPolicy, setShowEmojiPickerPolicy] = useState(false);

  const [propertyPolicyEmoji, setPropertyPolicyEmoji] = useState('📋');
  const [showEmojiPickerPropertyPolicy, setShowEmojiPickerPropertyPolicy] = useState(false);

  const [propertyServiceEmoji, setPropertyServiceEmoji] = useState('✨');
  const [showEmojiPickerPropertyService, setShowEmojiPickerPropertyService] = useState(false);

  // CRUD Room State
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [showRoomModal, setShowRoomModal] = useState(false);

  // Incident management states
  const [incidentModalOpen, setIncidentModalOpen] = useState(false);
  const [incidentRoomId, setIncidentRoomId] = useState('');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [incidentHotelFilter, setIncidentHotelFilter] = useState<string>('todos');
  const isPropertyEstablishment = (h: Hotel) => h.tipoEstablecimiento === 'casa' || h.tipoEstablecimiento === 'departamento';
  // Propiedad elegida en el filtro de incidencias (no tiene habitaciones: la incidencia es de toda la propiedad)
  const incidentFilterProperty = allowedOnlyProperties.find(h => h.id === incidentHotelFilter);

  // Variable pricing states
  const [selectedRoomForVariations, setSelectedRoomForVariations] = useState<Room | null>(null);
  const [showVariationsModal, setShowVariationsModal] = useState(false);
  const [newVarPrice, setNewVarPrice] = useState<number>(100);
  const [newVarDate, setNewVarDate] = useState<string>('');
  const [newVarDates, setNewVarDates] = useState<string[]>([]);
  const [newVarMotivo, setNewVarMotivo] = useState<string>('');
  const [newVarIsWeekend, setNewVarIsWeekend] = useState<boolean>(false);
  const [newVarIsAlways, setNewVarIsAlways] = useState<boolean>(false);
  const [activeUserDropdown, setActiveUserDropdown] = useState<string | null>(null);

  // Sandbox-safe Confirmation States
  const [confirmDeleteHotelId, setConfirmDeleteHotelId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);

  // Tracking states for room editing history
  const [originalRoomStatus, setOriginalRoomStatus] = useState<RoomStatus | null>(null);
  const [roomStatusChangeReason, setRoomStatusChangeReason] = useState("");

  // Reservations tab state
  const [searchResQuery, setSearchResQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("todos");
  const [resHotelFilter, setResHotelFilter] = useState("todos");

  // Reservation edit state
  const [selectedResToEdit, setSelectedResToEdit] = useState<Reservation | null>(null);
  const [previewingRes, setPreviewingRes] = useState<Reservation | null>(null);
  const [showResStatusModal, setShowResStatusModal] = useState(false);
  const [newResStatus, setNewResStatus] = useState<any>(null);
  const [statusChangeMessage, setStatusChangeMessage] = useState("");

  // Refunds tab states
  const [showRefundModal, setShowRefundModal] = useState(false);
  const hotelStepper = useFormStepper(3);
  const propStepper = useFormStepper(3);
  const roomStepper = useFormStepper(3);
  React.useEffect(() => { if (showHotelModal) hotelStepper.reset(); }, [showHotelModal]);
  React.useEffect(() => { if (showPropertyModal) propStepper.reset(); }, [showPropertyModal]);
  React.useEffect(() => { if (showRoomModal) roomStepper.reset(); }, [showRoomModal]);
  const [selectedResForRefund, setSelectedResForRefund] = useState<Reservation | null>(null);
  const [simulatedRequestDate, setSimulatedRequestDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [refundNote, setRefundNote] = useState<string>('');
  const [refundSearch, setRefundSearch] = useState<string>('');
  const [refundHotelFilter, setRefundHotelFilter] = useState<string>('todos');



  // Supabase states for database administration and setup
  const [supabaseSyncLoading, setSupabaseSyncLoading] = useState(false);
  const [supabaseSyncResult, setSupabaseSyncResult] = useState<any | null>(null);
  const [sqlCopied, setSqlCopied] = useState(false);
  const [supabaseTabError, setSupabaseTabError] = useState("");



  // Calculate reservations for the "Reservas" tab
  const getFilteredReservations = () => {
    // 1. Filter by role boundary
    const baseReservations = isSuper 
      ? reservations 
      : reservations.filter(res => res.hotelId === myHotelId || (activeUser.hotelIds && activeUser.hotelIds.includes(res.hotelId)));

    // 2. Filter by search & dropdown parameters
    return baseReservations.filter(res => {
      // Filter by Hotel selector if (isSuper or allowedHotels.length > 1) and not 'todos'
      if ((isSuper || allowedHotels.length > 1) && resHotelFilter !== 'todos' && res.hotelId !== resHotelFilter) {
        return false;
      }

      // Filter by status dropdown
      if (statusFilter !== 'todos') {
        if (statusFilter === 'eliminadas') {
          if (!res.eliminadaPorCliente) return false;
        } else {
          if (res.estado !== statusFilter) return false;
        }
      }

      // Guest details text search matching
      if (searchResQuery) {
        const queryLower = searchResQuery.toLowerCase();
        const guestObj = users.find(u => u.id === res.guestId);
        const nameMatch = guestObj ? `${guestObj.nombre} ${guestObj.apellido}`.toLowerCase().includes(queryLower) : false;
        const emailMatch = guestObj?.email?.toLowerCase().includes(queryLower) || false;
        const docMatch = guestObj?.documento?.toLowerCase().includes(queryLower) || false;
        const idMatch = res.id.toLowerCase().includes(queryLower) || (res.qrCode && res.qrCode.toLowerCase().includes(queryLower));

        return nameMatch || emailMatch || docMatch || idMatch;
      }

      return true;
    });
  };

  const paginatedReservations = getFilteredReservations();

  // Stats recalculations based on localized filter, role boundary, and date range parameters
  const getFilteredStats = () => {
    // Standard hotel admin is strictly locked to their single hotel's stats unless they have multiple hotels linked
    const selectedFilterId = (isSuper || allowedHotels.length > 1) ? dashboardHotelFilter : myHotelId;

    // 1. Filter reservations by hotel selection
    const firstFilteredReservations = selectedFilterId
      ? reservations.filter(r => r.hotelId === selectedFilterId)
      : (isSuper ? reservations : reservations.filter(r => allowedHotels.some(ah => ah.id === r.hotelId)));

    // 2. Filter reservations by date range (fechaEntrada)
    const filteredReservations = firstFilteredReservations.filter(r => {
      if (dashboardStartDate && r.fechaEntrada < dashboardStartDate) {
        return false;
      }
      if (dashboardEndDate && r.fechaEntrada > dashboardEndDate) {
        return false;
      }
      return true;
    });

    // 3. Filter rooms by hotel selection for capacity/occupancy calculations
    const filteredRooms = selectedFilterId
      ? rooms.filter(r => r.hotelId === selectedFilterId)
      : (isSuper ? rooms : rooms.filter(r => allowedHotels.some(ah => ah.id === r.hotelId)));

    const totalIngresos = filteredReservations
      .filter(r => r.estado === 'ocupada' || r.estado === 'finalizada')
      .reduce((sum, r) => sum + r.total, 0);

    const habOcupadas = filteredRooms.filter(r => r.estado === 'ocupado').length;
    const habDisponibles = filteredRooms.filter(r => r.estado === 'disponible').length;
    const habMantenimiento = filteredRooms.filter(r => r.estado === 'mantenimiento').length;
    const habReservadas = filteredRooms.filter(r => r.estado === 'reservado').length;

    const ocupacionPorcentaje = filteredRooms.length > 0
      ? Math.round((habOcupadas / filteredRooms.length) * 100)
      : 0;

    // Build matching hotel breakdowns
    const targetHotelsForBreakdown = selectedFilterId
      ? hotels.filter(h => h.id === selectedFilterId)
      : (isSuper ? hotels : allowedHotels);

    const dynamicBreakdown = targetHotelsForBreakdown.map(hotel => {
      const hotelRevenue = filteredReservations
        .filter(r => r.hotelId === hotel.id && (r.estado === 'ocupada' || r.estado === 'finalizada'))
        .reduce((sum, r) => sum + r.total, 0);
      return {
        name: hotel.nombre,
        ingresos: parseFloat(hotelRevenue.toFixed(2))
      };
    });

    // Frequent clients matching reservations in my filtered list
    const clientReservationCounts: { [guestId: string]: number } = {};
    filteredReservations.forEach(r => {
      clientReservationCounts[r.guestId] = (clientReservationCounts[r.guestId] || 0) + 1;
    });

    const calculatedClientesFrecuentes = Object.entries(clientReservationCounts)
      .map(([guestId, count]) => {
        const u = users.find(usr => usr.id === guestId);
        return {
          id: guestId,
          nombre: u ? `${u.nombre} ${u.apellido}` : 'Huésped Anónimo',
          email: u ? u.email : '',
          avatar: u ? u.avatar : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100',
          reservas: count
        };
      })
      .sort((a, b) => b.reservas - a.reservas)
      .slice(0, 3);

    return {
      totalIngresos,
      totalReservas: filteredReservations.length,
      completadas: filteredReservations.filter(r => r.estado === 'finalizada').length,
      activas: filteredReservations.filter(r => r.estado === 'ocupada' || r.estado === 'confirmada').length,
      canceladas: filteredReservations.filter(r => r.estado === 'cancelada').length,
      totalHabitacionesCount: filteredRooms.length,
      habOcupadas,
      habDisponibles,
      habMantenimiento,
      habReservadas,
      ocupacionPorcentaje,
      ingresosPorHotel: dynamicBreakdown,
      statusPie: [
        { name: 'Ocupadas', value: habOcupadas, color: '#f59e0b' },
        { name: 'Disponibles', value: habDisponibles, color: '#10b981' },
        { name: 'En Mantenimiento', value: habMantenimiento, color: '#ef4444' },
        { name: 'Reservadas', value: habReservadas, color: '#3b82f6' }
      ],
      clientesFrecuentes: calculatedClientesFrecuentes.length > 0 ? calculatedClientesFrecuentes : statistics.clientesFrecuentes.slice(0, 3)
    };
  };

  const currentStats = getFilteredStats();

  // Handle Hotel Save submit form
  const handleHotelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHotel) return;

    // Ensure the hotel uses one of the 5 images for its brand logo and cover
    if (editingHotel.imagenes && editingHotel.imagenes.length > 0) {
      const isLogoInImgs = editingHotel.imagenes.includes(editingHotel.logo);
      if (!isLogoInImgs) {
        editingHotel.logo = editingHotel.imagenes[0];
        editingHotel.portada = editingHotel.imagenes[0];
      }
    }

    onSaveHotel(await withStoredImages(editingHotel, imageFolder('hotels', editingHotel.id)));
    setShowHotelModal(false);
    setEditingHotel(null);
  };

  /**
   * Antes de guardar: pasa a Roomia las fotos que aún sean enlaces externos o base64
   * (por ejemplo, las que traen por defecto los formularios nuevos).
   */
  const withStoredImages = async <T extends { imagenes?: string[]; logo?: string; portada?: string }>(item: T, folder: string): Promise<T> => {
    const pending = [...(item.imagenes || []), item.logo, item.portada].some(u => !!u && !isStoredInRoomia(u) && !isVideoLink(u));
    if (!pending) return item;
    notifyToast('⏳ Guardando las fotos en Roomia…');
    const { item: stored, failed } = await storeImagesOf(item, folder);
    if (failed > 0) notify.warning(`${failed} foto(s) no se pudieron copiar a Roomia y quedan como enlace externo.`);
    return stored;
  };

  // --- FOTOS: todas se guardan en el almacenamiento de Roomia (src/utils/images.ts) ---
  const [imageBusy, setImageBusy] = useState<null | 'hotel' | 'room' | 'property'>(null);

  const imagesOf = (target: 'hotel' | 'room' | 'property') =>
    (target === 'hotel' ? editingHotel?.imagenes : target === 'property' ? editingProperty?.imagenes : editingRoom?.imagenes) || [];

  const folderOf = (target: 'hotel' | 'room' | 'property') =>
    target === 'room'
      ? imageFolder('hotels', editingRoom?.hotelId)
      : imageFolder('hotels', target === 'hotel' ? editingHotel?.id : editingProperty?.id);

  /** Agrega una dirección ya guardada en Roomia (o un video) a la lista, con tope de 15 */
  const appendImage = (target: 'hotel' | 'room' | 'property', url: string) => {
    const add = (list?: string[]) => [...(list || []), url].slice(0, 15);
    if (target === 'hotel') setEditingHotel(prev => (prev ? { ...prev, imagenes: add(prev.imagenes) } : prev));
    else if (target === 'property') setEditingProperty(prev => (prev ? { ...prev, imagenes: add(prev.imagenes) } : prev));
    else setEditingRoom(prev => (prev ? { ...prev, imagenes: add(prev.imagenes) } : prev));
  };

  // Foto desde el dispositivo: se reduce y se sube al almacenamiento de Roomia
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, target: 'hotel' | 'room' | 'property') => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (imagesOf(target).length >= 15) {
      notify.warning("Llegaste al límite de 15 fotos o videos.");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      notify.warning("La foto pesa más de 25 MB. Elige una más liviana.");
      return;
    }
    setImageBusy(target);
    try {
      const url = await uploadImageFile(file, folderOf(target));
      appendImage(target, url);
      notify.success("Foto subida.");
    } catch (err: any) {
      notify.warning(`${friendlyError(err, 'imagen')}`);
    } finally {
      setImageBusy(null);
    }
  };

  // Foto por enlace: Roomia la copia a su almacenamiento (los videos se guardan como enlace)
  const addImageLink = async (target: 'hotel' | 'room' | 'property', raw: string): Promise<boolean> => {
    const value = raw.trim();
    if (!value) return false;
    if (imagesOf(target).length >= 15) {
      notify.warning("Llegaste al límite de 15 fotos o videos.");
      return false;
    }
    setImageBusy(target);
    try {
      const url = await importImageFromUrl(value, folderOf(target));
      appendImage(target, url);
      notifyToast(isVideoLink(value) ? "✅ Video agregado." : "✅ Imagen copiada a Roomia.");
      return true;
    } catch (err: any) {
      notify.warning(`${friendlyError(err, 'imagen')}`);
      return false;
    } finally {
      setImageBusy(null);
    }
  };

  // Handle Room Save submit form
  const handleRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom) return;

    const targetHotelId = editingRoom.hotelId || allowedOnlyHotels[0]?.id || hotels[0]?.id || '';
    if (!targetHotelId) {
      notify.warning("Debes seleccionar o crear primero un hotel/establecimiento antes de agregar habitaciones.");
      return;
    }

    const roomToSave = {
      ...editingRoom,
      hotelId: targetHotelId
    };

    // If room status changed, call the dedicated hook to alert active guests and create logs
    if (originalRoomStatus && roomToSave.estado !== originalRoomStatus && onUpdateRoomStatus) {
      onUpdateRoomStatus(roomToSave.id, roomToSave.estado, activeUser.nombre, activeUser.rol, roomStatusChangeReason);
    }

    onSaveRoom(await withStoredImages(roomToSave, imageFolder('hotels', roomToSave.hotelId)));
    setShowRoomModal(false);
    setEditingRoom(null);
  };

  // Quick initiate creation of new hotel
  const startCreateHotel = () => {
    if (!canCreateProperty) return; // Superadmin o anfitrión dentro del límite de su plan
    setEditingHotel({
      id: `hotel-${Date.now()}`,
      // El anfitrión queda como dueño de lo que crea (la base también lo asegura)
      ...(activeUser.rol === 'hotel_admin' ? { ownerId: activeUser.id } : {}),
      nombre: '',
      logo: 'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?w=150',
      portada: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=500',
      imagenes: [
        'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=500',
        'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?w=500'
      ],
      descripcion: '',
      ubicacion: '',
      coordenadas: { lat: 19.4273, lng: -99.1676 },
      googleMapsUrl: '',
      servicios: ['Wi-Fi de Alta Velocidad', 'Café Filtro', 'Piscina Común'],
      politicas: ['Check-in: A partir de las 15:00', 'Check-out: Hasta las 11:00'],
      horarios: { checkIn: '15:00', checkOut: '11:00' },
      contacto: { telefono: '', email: '' },
      redesSociales: {},
      estado: 'activo',
      tipoEstablecimiento: 'hotel',
      serviciosDetallados: [
        { id: 'breakfast', nombre: 'Desayuno Premium Orgánico', precio: 15, descripcion: 'Ingredientes de granja locales servidos a la habitación', estado: 'activo', emoji: '🍳' },
        { id: 'spa', nombre: 'Pase de Acceso Completo al Spa', precio: 25, descripcion: 'Masajes hidrotermales, sauna de vapor seco y toallas aromatizadas', estado: 'activo', emoji: '💆' },
        { id: 'airport', nombre: 'Traslado Terrestre Aeropuerto-Hotel', precio: 30, descripcion: 'Conductor bilingüe privado en sedán eléctrico de lujo', estado: 'activo', emoji: '🚕' },
        { id: 'wifi', nombre: 'Pase de Oficina WiFi 6E Ultrawide', precio: 10, descripcion: 'Canales ilimitados dedicados para streaming y co-working', estado: 'activo', emoji: '📶' }
      ],
      propietario: { nombre: '', telefono: '', email: '', documento: '' },
      detallesInmueble: { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }
    });
    setShowHotelModal(true);
  };

  const startCreateProperty = () => {
    setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo' });
    setEditingProperty({
      id: `hotel-${Date.now()}`,
      ...(activeUser.rol === 'hotel_admin' ? { ownerId: activeUser.id } : {}),
      nombre: '',
      logo: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=150',
      portada: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=500',
      imagenes: [
        'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=500',
        'https://images.unsplash.com/photo-1570129477492-45c003edd2be?w=500'
      ],
      descripcion: '',
      ubicacion: '',
      coordenadas: { lat: -1.8312, lng: -78.1834 },
      googleMapsUrl: '',
      servicios: ['Agua Caliente', 'Wifi Fibra Óptica', 'Estacionamiento Autónomo'],
      politicas: ['Cuidado e higiene obligatoria del espacio', 'No se permiten ruidos molestos'],
      horarios: { checkIn: '12:00', checkOut: '14:00' },
      contacto: { telefono: '', email: '' },
      redesSociales: {},
      estado: 'activo',
      tipoEstablecimiento: 'casa',
      finalidad: 'alquiler',
      serviciosDetallados: [],
      adicionarIva: true,
      propietario: { nombre: '', telefono: '', email: '', documento: '' },
      detallesInmueble: { habitaciones: 0, banos: 0, metrosCuadrados: undefined, amueblado: false, tieneEstacionamiento: false, adicionarIva: true }
    });
    setShowPropertyModal(true);
  };

  const handlePropertySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProperty) return;

    if (editingProperty.detallesInmueble) {
      if (editingProperty.detallesInmueble.habitaciones === undefined || editingProperty.detallesInmueble.habitaciones === null || isNaN(editingProperty.detallesInmueble.habitaciones)) {
        notify.warning("Ingresa el número de habitaciones.");
        return;
      }
      if (editingProperty.detallesInmueble.banos === undefined || editingProperty.detallesInmueble.banos === null || isNaN(editingProperty.detallesInmueble.banos)) {
        notify.warning("Ingresa el número de baños.");
        return;
      }
      if (!editingProperty.detallesInmueble.metrosCuadrados || isNaN(editingProperty.detallesInmueble.metrosCuadrados)) {
        notify.warning("Ingresa la superficie en m².");
        return;
      }
    }

    if (!editingProperty.propietario?.nombre || !editingProperty.propietario?.telefono || !editingProperty.propietario?.email) {
      notify.warning("Completa los datos de contacto del propietario (nombre, teléfono y correo).");
      return;
    }

    if (!editingProperty.nombre) {
      notify.warning("Ingresa el nombre del inmueble o propiedad.");
      return;
    }

    if (!editingProperty.ubicacion) {
      notify.warning("Ingresa la ubicación exacta de la propiedad.");
      return;
    }

    if (editingProperty.imagenes && editingProperty.imagenes.length > 0) {
      const isLogoInImgs = editingProperty.imagenes.includes(editingProperty.logo);
      if (!isLogoInImgs) {
        editingProperty.logo = editingProperty.imagenes[0];
        editingProperty.portada = editingProperty.imagenes[0];
      }
    }

    const toSave = await withStoredImages(editingProperty, imageFolder('hotels', editingProperty.id));
    onSaveHotel(toSave);
    setShowPropertyModal(false);
    setEditingProperty(null);
  };

  // Quick initiate creation of new room
  const startCreateRoom = () => {
    setEditingRoom({
      id: `room-${Date.now()}`,
      hotelId: allowedOnlyHotels[0]?.id || hotels[0]?.id || '',
      numero: '',
      nombre: '',
      descripcion: '',
      precio: 150,
      capacidad: 2,
      camas: 1,
      tipo: 'Estándar',
      imagenes: ['https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=500'],
      servicios: ['Ducha Lluvia', 'TV', 'Aire Acondicionado'],
      estado: 'disponible'
    });
    setOriginalRoomStatus(null);
    setRoomStatusChangeReason("");
    setShowRoomModal(true);
  };

  const getTabLabel = () => {
    switch (adminTab) {
      case 'club': return 'Fidelización';
      case 'guide': return 'Guía turística';
      case 'dashboard':
        return 'Dashboard';
      case 'hotels':
        return 'Hoteles';
      case 'properties':
        return 'Propiedades';
      case 'rooms':
        return 'Habitaciones';
      case 'users':
        return 'Usuarios';
      case 'logs':
        return 'Auditoría / Bitácora';
      case 'reservations':
        return 'Reservas';
      case 'refunds':
        return 'Reembolsos';
      case 'incidents':
        return 'Incidencias';
      case 'plan':
        return 'Mi plan';
      case 'subscriptions':
        return 'Suscripciones';
      case 'billing':
        return 'Facturación SRI';
      default:
        return 'General';
    }
  };

  // Reservaciones canceladas con reembolso por procesar (tabla de Reembolsos y su PDF)
  const getDaysDiff = (checkInStr: string, requestStr: string) => {
    if (!checkInStr || !requestStr) return 0;
    const checkIn = new Date(checkInStr + 'T00:00:00');
    const request = new Date(requestStr + 'T00:00:00');
    const diffTime = checkIn.getTime() - request.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const getRefundCategory = (res: Reservation, requestDate: string) => {
    const montoAbonado = res.montoPagado !== undefined ? res.montoPagado : (res.estado === 'pendiente' ? 0 : res.total);

    if (res.estado === 'pendiente' || montoAbonado <= 0) {
      return {
        percent: 0,
        label: 'Sin pago - Solo Cancelación',
        color: 'bg-warning-50 text-warning-800 border-warning-200',
        applyRefund: false,
        desc: 'No se registró ningún abono. Pasa directo a Cancelada sin reembolso.'
      };
    }
    
    const days = getDaysDiff(res.fechaEntrada, requestDate);
    
    if (days >= 15) {
      return {
        percent: 100,
        label: 'Reembolso Completo (100%)',
        color: 'bg-success-50 text-success-800 border-success-200',
        applyRefund: true,
        desc: '🟢 Reembolso del 100% de lo abonado. Cancelación temprana sin costo administrativo.'
      };
    } else if (days >= 7) {
      return {
        percent: 50,
        label: 'Reembolso Parcial (50%)',
        color: 'bg-info-50 text-info-800 border-info-200',
        applyRefund: true,
        desc: '🔵 Reembolso del 50% de lo abonado. Retención por bloqueo de habitación.'
      };
    } else if (days >= 3) {
      return {
        percent: 20,
        label: 'Reembolso Mínimo (20%)',
        color: 'bg-warning-50 text-warning-800 border-warning-200',
        applyRefund: true,
        desc: '🟡 Reembolso del 20% de lo abonado. Penalidad moderada por cancelación corta.'
      };
    } else {
      return {
        percent: 0,
        label: 'Penalización Completa (0%)',
        color: 'bg-danger-50 text-danger-800 border-danger-200',
        applyRefund: true,
        desc: '🔴 Reembolso del 0%. No aplica devolución de dinero por cancelación tardía (menos de 3 días).'
      };
    }
  };

  const refundRows = allowedReservations.filter(res => {
    // 1. Only show canceled reservations
    if (res.estado !== 'cancelada') return false;

    // 2. Must qualify for a refund (anticipation >= 3 days)
    const days = getDaysDiff(res.fechaEntrada, simulatedRequestDate);
    if (days < 3) return false;

    // 3. Must have positive refund category
    const diag = getRefundCategory(res, simulatedRequestDate);
    if (!diag.applyRefund || diag.percent === 0) return false;

    // Apply search filter
    const guest = users.find(u => u.id === res.guestId);
    const guestName = guest ? `${guest.nombre} ${guest.apellido}` : 'Huésped';
    const guestEmail = guest?.email || '';
    const matchesSearch = res.id.toLowerCase().includes(refundSearch.toLowerCase()) ||
      guestName.toLowerCase().includes(refundSearch.toLowerCase()) ||
      guestEmail.toLowerCase().includes(refundSearch.toLowerCase());
    
    // Apply hotel filter
    const matchesHotel = refundHotelFilter === 'todos' ? true : res.hotelId === refundHotelFilter;

    return matchesSearch && matchesHotel;
  });

  const [downloadingRefunds, setDownloadingRefunds] = useState(false);

  // Plan del administrador de hotel: aviso de vencimiento y bloqueo de altas si está suspendido
  const [planInfo, setPlanInfo] = useState<{ status: EffectiveStatus; left: number | null; planId: string | null } | null>(null);
  React.useEffect(() => {
    if (activeUser.rol !== 'hotel_admin') { setPlanInfo(null); return; }
    let alive = true;
    fetchMySubscription(activeUser.id)
      .then(sub => { if (alive) setPlanInfo({ status: effectiveStatus(sub), left: daysLeft(sub), planId: sub?.planId ?? null }); })
      .catch(() => { if (alive) setPlanInfo(null); });
    return () => { alive = false; };
  }, [activeUser.id, activeUser.rol, adminTab === 'plan']);
  /** Sin plan todavía no se bloquea: solo suspendido o cancelado */
  const planBlocked = !!planInfo && !canOperate(planInfo.status);
  const planBlockedTitle = planBlocked ? 'Tu plan está suspendido. Págalo en "Mi plan" para volver a crear.' : undefined;
  // Varias propiedades: el anfitrión crea propiedades hasta el límite de su plan
  const ownedCount = activeUser.hotelIds?.length ?? (activeUser.hotelId ? 1 : 0);
  const maxProperties = propertyLimit(planInfo?.planId);
  const canCreateProperty = isSuper || (activeUser.rol === 'hotel_admin' && !planBlocked && ownedCount < maxProperties);
  const createPropertyTitle = isSuper ? undefined : planBlocked ? planBlockedTitle
    : ownedCount >= maxProperties ? `Tu plan permite ${maxProperties} ${maxProperties === 1 ? 'propiedad' : 'propiedades'}. Cambia de plan en "Mi plan" para agregar más.` : undefined;

  /** Rol de quien usa el panel, junto al título de cada pestaña */
  const roleBadge = (
    <Badge tone={activeUser.rol === 'super_admin' ? 'brand' : 'info'}>
      {activeUser.rol === 'super_admin' ? 'Superadministrador' : 'Administrador de hotel'}
    </Badge>
  );

  /** Descarga en PDF la lista de reservaciones registradas, con los filtros que estén aplicados */
  const downloadRefundsPdf = async () => {
    if (downloadingRefunds || refundRows.length === 0) return;
    setDownloadingRefunds(true);
    try {
      const hotelName = refundHotelFilter === 'todos'
        ? (isSuper ? 'Todos los establecimientos' : (allowedHotels[0]?.nombre || ''))
        : (allowedHotels.find(h => h.id === refundHotelFilter)?.nombre || '');
      const filters = [hotelName, refundSearch.trim() ? `búsqueda "${refundSearch.trim()}"` : '', `fecha de solicitud ${simulatedRequestDate}`]
        .filter(Boolean)
        .join(' · ');
      const doc = await buildTableReport({
        title: 'Reservaciones registradas',
        subtitle: filters,
        columns: [
          { title: 'Código', weight: 1.3 },
          { title: 'Huésped', weight: 1.6 },
          { title: 'Establecimiento', weight: 1.6 },
          { title: 'Estadía', weight: 1.5 },
          { title: 'Total', weight: 0.9, align: 'right' },
          { title: 'Abonado', weight: 0.9, align: 'right' },
          { title: 'Anticipación', weight: 0.9, align: 'center' },
          { title: 'Diagnóstico', weight: 1.6 },
          { title: 'Reembolso', weight: 0.9, align: 'right' },
          { title: 'Estado', weight: 1 }
        ],
        rows: refundRows.map(res => {
          const guest = users.find(u => u.id === res.guestId);
          const hotel = hotels.find(h => h.id === res.hotelId);
          const room = rooms.find(r => r.id === res.roomId);
          const diag = getRefundCategory(res, simulatedRequestDate);
          const paid = res.montoPagado !== undefined ? res.montoPagado : res.total;
          const days = getDaysDiff(res.fechaEntrada, simulatedRequestDate);
          return [
            res.id,
            guest ? `${guest.nombre} ${guest.apellido}` : 'Huésped particular',
            `${hotel?.nombre || 'Sin establecimiento'} · Hab. ${room?.numero || 'S/N'}`,
            `${res.fechaEntrada} al ${res.fechaSalida}`,
            `$${Number(res.total).toFixed(2)}`,
            `$${Number(paid).toFixed(2)}`,
            `${days} ${days === 1 ? 'día' : 'días'}`,
            diag.label,
            `$${((diag.percent * paid) / 100).toFixed(2)} (${diag.percent}%)`,
            (res.mensajeCambio || '').includes('REEMBOLSO_PAGADO') ? 'Devuelto' : 'Por devolver'
          ];
        }),
        emptyText: 'No hay reservaciones canceladas con reembolso por procesar.'
      });
      const fileName = `Roomia PMS - Reservaciones - ${new Date().toISOString().slice(0, 10)}.pdf`;
      if (isNativeApp()) {
        const inDocs = await savePdfNative(doc.output('datauristring'), fileName, 'Reservaciones registradas');
        if (inDocs) notify.success('PDF guardado en Documentos/Roomia.');
      } else {
        doc.save(fileName);
      }
    } catch (err) {
      console.error('Error al generar el PDF de reservaciones', err);
      notify.error(friendlyError(err, 'pdf'));
    } finally {
      setDownloadingRefunds(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">

      {/* ADMIN CONTROL PANEL HEADER */}
      {planInfo && adminTab !== 'plan' && (planInfo.status === 'vencida' || planInfo.status === 'suspendida' || planInfo.status === 'cancelada' || (planInfo.left !== null && planInfo.left <= 5)) && (
        <div className={`mb-6 flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
          planInfo.status === 'suspendida' || planInfo.status === 'cancelada' ? 'border-danger-200 bg-danger-50' : 'border-warning-200 bg-warning-50'
        }`}>
          <p className={`text-sm ${planInfo.status === 'suspendida' || planInfo.status === 'cancelada' ? 'text-danger-800' : 'text-warning-800'}`}>
            {planInfo.status === 'suspendida'
              ? 'Tu plan está suspendido: tu establecimiento no recibe reservas nuevas y no puedes crear habitaciones ni propiedades.'
              : planInfo.status === 'cancelada'
                ? 'Tu plan está cancelado. Escríbenos para reactivarlo.'
                : planInfo.status === 'vencida'
                  ? 'Tu plan venció. Págalo antes de que terminen los días de gracia para seguir recibiendo reservas.'
                  : `Tu plan vence ${planInfo.left === 0 ? 'hoy' : `en ${planInfo.left} ${planInfo.left === 1 ? 'día' : 'días'}`}.`}
          </p>
          {planInfo.status !== 'cancelada' && (
            <Button size="sm" onClick={() => setAdminTab('plan')} className="shrink-0">Ir a Mi plan</Button>
          )}
        </div>
      )}

      {/* El Dashboard tiene su propio encabezado (con el período); el resto de pestañas, este */}
      {adminTab !== 'dashboard' && adminTab !== 'plan' && adminTab !== 'subscriptions' && adminTab !== 'billing' && (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-2xl font-bold text-brand-navy1">{getTabLabel()}</h3>
            {roleBadge}
          </div>
          {activeUser.rol === 'hotel_admin' && onChangeActiveHotel && (
            <PropertySwitcher
              hotels={hotels.filter(h => activeUser.hotelIds?.includes(h.id))}
              value={activeUser.hotelId}
              onChange={onChangeActiveHotel}
            />
          )}
        </div>
      )}

      {adminTab === 'plan' && activeUser.rol === 'hotel_admin' && (
        <PlanView activeUser={activeUser} hotels={hotels} rooms={rooms} />
      )}

      {adminTab === 'billing' && (isSuper || (activeUser.rol === 'hotel_admin' && sriModulo === true)) && (
        <FacturacionView activeUser={activeUser} hotels={allowedHotels} />
      )}
      {adminTab === 'billing' && activeUser.rol === 'hotel_admin' && sriModulo === false && (
        <div className="rounded-2xl border border-info-200 bg-info-50 p-5 space-y-3">
          <p className="text-sm text-info-900">La facturación electrónica del SRI es un módulo adicional. Inclúyelo al pagar tu plan para emitir facturas desde Roomia.</p>
          <Button size="sm" onClick={() => setAdminTab('plan')}>Ir a Mi plan</Button>
        </div>
      )}

      {adminTab === 'subscriptions' && isSuper && (
        <SubscriptionsView users={users} hotels={hotels} rooms={rooms} />
      )}

      {adminTab === 'club' && <ClubDesk hotels={allowedHotels} selected={myHotelId} isSuper={isSuper}/>}
      {adminTab === 'guide' && <HotelGuides hotels={allowedHotels}/>}
      {/* MAIN ADMIN GRAPHICS DASHBOARD TAB */}
      {adminTab === 'dashboard' && (
        <DashboardView
          hotels={allowedHotels}
          rooms={rooms.filter(r => allowedHotels.some(h => h.id === r.hotelId))}
          reservations={reservations.filter(r => allowedHotels.some(h => h.id === r.hotelId))}
          users={users}
          reviews={reviews}
          externalBlocks={externalBlocks}
          icalFeeds={icalFeeds}
          hotelFilter={(isSuper || allowedHotels.length > 1) ? dashboardHotelFilter : myHotelId}
          onHotelFilterChange={setDashboardHotelFilter}
          canFilterHotels={isSuper || allowedHotels.length > 1}
          onNavigate={(tab) => setAdminTab(tab)}
          badge={roleBadge}
        />
      )}

      {/* CRUD HOTEL MANAGEMENT */}
      {adminTab === 'hotels' && (
        <div className="space-y-6 animate-fade-in">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Hoteles ({allowedOnlyHotels.length})</h4>
              <p className="mt-1 text-sm text-neutral-500">
                {isSuper
                  ? 'Agrega, desactiva o edita las fichas de los hoteles.'
                  : 'Edita la información pública, los servicios y las políticas de tu hotel.'
                }
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  setAdminTab('rooms');
                }}
                variant="primary" size="md"
              >
                <Home className="w-4 h-4" />
                <span>Habitaciones</span>
              </Button>

              {(isSuper || activeUser.rol === 'hotel_admin') && (
                <Button
                  onClick={startCreateHotel}
                  variant="primary" size="md"
                  disabled={!canCreateProperty}
                  title={createPropertyTitle}
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar Hotel</span>
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {allowedOnlyHotels.map(h => (
              <div key={h.id} className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm space-y-4 hover:shadow-sm transition-all">
                <div className="flex justify-between items-start gap-4">
                  <div className="flex gap-3">
                    <img src={h.logo} alt="brand logo" className="w-12 h-12 object-cover rounded-xl border border-neutral-200 shrink-0" />
                    <div>
                      <h5 className="font-semibold text-neutral-800 text-base">{h.nombre}</h5>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className={`inline-block text-micro uppercase font-bold px-1.5 py-0.5 rounded-lg ${h.estado === 'activo' ? 'bg-success-50 text-success-700 border border-success-200' : 'bg-danger-50 text-danger-700 border border-danger-200'}`}>
                          {h.estado}
                        </span>
                        <span className={`inline-block text-micro uppercase font-bold px-1.5 py-0.5 rounded-lg border ${
                          h.tipoEstablecimiento === 'casa' ? 'bg-info-50 text-info-700 border-info-200' :
                          h.tipoEstablecimiento === 'departamento' ? 'bg-neutral-50 text-neutral-700 border-neutral-200' :
                          'bg-info-50 text-info-700 border-info-200'
                        }`}>
                          {h.tipoEstablecimiento === 'casa' ? '🏡 Casa' :
                           h.tipoEstablecimiento === 'departamento' ? '🏢 Departamento' :
                           '🏨 Hotel'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Actions buttons */}
                  <div className="flex gap-1.5">
                    <Button
                      onClick={() => {
                        setEditingHotel({ ...h });
                        setShowHotelModal(true);
                      }}
                      variant="icon"
                      title="Editar Ficha del Establecimiento"
                    >
                      <Edit3 className="w-4 h-4" />
                    </Button>
                    {isSuper && (
                      confirmDeleteHotelId === h.id ? (
                        <div className="flex items-center gap-1 bg-danger-50 p-1 rounded-lg border border-danger-200">
                          <Button
                            onClick={() => setConfirmDeleteHotelId(null)}
                            variant="ghost" size="sm"
                          >
                            Cancelar
                          </Button>
                          <Button
                            onClick={() => {
                              onDeleteHotel(h.id);
                              setConfirmDeleteHotelId(null);
                            }}
                            variant="danger" size="sm"
                          >
                            Sí, Borrar
                          </Button>
                        </div>
                      ) : (
                        <Button
                          onClick={() => setConfirmDeleteHotelId(h.id)}
                          variant="icon"
                          title="Eliminar Propiedad"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      )
                    )}
                  </div>
                </div>

                <p className="text-xs text-neutral-500 leading-normal line-clamp-3">{h.descripcion}</p>

                {/* Specifics of Houses and Apartments */}
                {(h.tipoEstablecimiento === 'casa' || h.tipoEstablecimiento === 'departamento') && h.detallesInmueble && (
                  <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 text-micro font-medium text-neutral-600 grid grid-cols-2 gap-2">
                    <div className="flex items-center gap-1">
                      <span>🛏️ Habitaciones:</span> <strong className="text-neutral-800">{h.detallesInmueble.habitaciones}</strong>
                    </div>
                    <div className="flex items-center gap-1">
                      <span>🚿 Baños:</span> <strong className="text-neutral-800">{h.detallesInmueble.banos}</strong>
                    </div>
                    <div className="flex items-center gap-1">
                      <span>📐 Superficie:</span> <strong className="text-neutral-800">{h.detallesInmueble.metrosCuadrados || 'N/D'} m²</strong>
                    </div>
                    <div className="flex items-center gap-1">
                      <span>🛋️ Amueblado:</span> <strong className="text-neutral-800">{h.detallesInmueble.amueblado !== false ? 'Sí' : 'No'}</strong>
                    </div>
                    <div className="col-span-2 flex items-center gap-1 text-micro text-neutral-400 mt-1 pt-1 border-t border-dashed border-neutral-200">
                      <span>🚘 Estacionamiento:</span> <strong className="text-neutral-600 font-semibold">{h.detallesInmueble.tieneEstacionamiento ? 'Sí, privado' : 'No cuenta'}</strong>
                    </div>
                  </div>
                )}

                {/* Owner Information Card */}
                {(h.tipoEstablecimiento === 'casa' || h.tipoEstablecimiento === 'departamento') && h.propietario && (
                  <div className="bg-teal-50/50 p-3 rounded-xl border border-teal-100 text-micro space-y-1.5">
                    <p className="font-bold text-teal-800 uppercase tracking-widest text-micro">Información del Propietario</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-neutral-600 font-medium">
                      <div>
                        <span className="text-neutral-400 block text-micro uppercase">Propietario:</span>
                        <span className="text-neutral-800 font-semibold">{h.propietario.nombre}</span>
                      </div>
                      <div>
                        <span className="text-neutral-400 block text-micro uppercase">Teléfono Contacto:</span>
                        <a href={`tel:${h.propietario.telefono}`} className="text-teal-700 font-bold hover:underline font-mono">{h.propietario.telefono}</a>
                      </div>
                      <div className="sm:col-span-2">
                        <span className="text-neutral-400 block text-micro uppercase">Correo de Contacto:</span>
                        <code className="text-neutral-700 bg-white px-1.5 py-0.5 rounded-lg border border-neutral-200 text-micro block truncate">{h.propietario.email}</code>
                      </div>
                      {h.propietario.documento && (
                        <div className="sm:col-span-2">
                          <span className="text-neutral-400 block text-micro uppercase">Documento Identidad:</span>
                          <span className="text-neutral-800 font-mono text-micro">{h.propietario.documento}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-micro text-neutral-500 pt-3 border-t border-neutral-100 items-center">
                  <div>
                    <span className="text-neutral-400 font-medium">Ubicación Física:</span>
                    <p className="truncate block font-semibold text-neutral-700 max-w-[130px]">{h.ubicacion}</p>
                  </div>
                  <div>
                    <span className="text-neutral-400 font-medium">Configuración de Suites:</span>
                    <p className="font-semibold text-neutral-800">
                      {h.tipoEstablecimiento === 'casa' || h.tipoEstablecimiento === 'departamento' 
                        ? '1 Alquiler Completo'
                        : `${rooms.filter(r => r.hotelId === h.id).length} suites registradas`
                      }
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* CRUD PROPERTIES (RENTAL & SALE) SYSTEM */}
      {adminTab === 'properties' && (
        <div className="space-y-6 animate-fade-in ">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Propiedades ({allowedOnlyProperties.length})</h4>
              <p className="mt-1 text-sm text-neutral-500">
                Casas y departamentos en alquiler o en venta, con el contacto del propietario.
              </p>
            </div>
            {(isSuper || activeUser.rol === 'hotel_admin') && (
              <Button
                onClick={startCreateProperty}
                variant="primary" size="md"
                disabled={!canCreateProperty}
                title={createPropertyTitle}
              >
                <Plus className="w-4 h-4" />
                <span>Nueva propiedad</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {allowedOnlyProperties.length === 0 ? (
              <div className="col-span-2 text-center py-12 bg-white rounded-2xl border border-dashed border-neutral-200">
                <Building className="w-12 h-12 text-neutral-300 mx-auto mb-3" />
                <h5 className="font-bold text-neutral-700">No hay propiedades registradas</h5>
                <p className="text-xs text-neutral-400 mt-1">Cree una nueva propiedad para publicarla en alquiler o venta.</p>
                {(isSuper || activeUser.rol === 'hotel_admin') && (
                  <Button
                    onClick={startCreateProperty}
                    variant="primary" size="md" className="mt-4"
                    disabled={!canCreateProperty}
                    title={createPropertyTitle}
                  >
                    Crear Nueva Propiedad
                  </Button>
                )}
              </div>
            ) : (
              allowedOnlyProperties.map(h => (
                <div key={h.id} className="bg-white rounded-2xl border border-neutral-200 p-5 shadow-sm space-y-4 hover:shadow-sm transition-all ">
                  <div className="flex justify-between items-start gap-4">
                    <div className="flex gap-3">
                      <img src={h.logo} alt="brand logo" className="w-12 h-12 object-cover rounded-xl border border-neutral-200 shrink-0" />
                      <div>
                        <h5 className="font-semibold text-neutral-800 text-base flex items-center gap-2">
                          {h.nombre}
                        </h5>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className={`inline-block text-micro uppercase font-bold px-1.5 py-0.5 rounded-lg ${h.estado === 'activo' ? 'bg-success-50 text-success-700 border border-success-200' : 'bg-danger-50 text-danger-700 border border-danger-200'}`}>
                            {h.estado}
                          </span>
                          <span className={`inline-block text-micro uppercase font-bold px-1.5 py-0.5 rounded-lg border ${
                            h.tipoEstablecimiento === 'casa' ? 'bg-info-50 text-info-700 border-info-200' : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                          }`}>
                            {h.tipoEstablecimiento === 'casa' ? '🏡 Casa' : '🏢 Departamento'}
                          </span>
                          <span className={`inline-block text-micro uppercase font-bold px-1.5 py-0.5 rounded-lg border ${
                            h.finalidad === 'venta' ? 'bg-warning-100 text-warning-800 border-warning-300' : 'bg-info-100 text-info-800 border-info-300'
                          }`}>
                            {h.finalidad === 'venta' ? '🏷️ En Venta' : '🔑 En Alquiler'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Actions buttons */}
                    <div className="flex gap-1.5">
                      <Button
                        onClick={() => {
                          setEditingProperty({ 
                            ...h, 
                            servicios: h.servicios || [],
                            serviciosDetallados: h.serviciosDetallados || [] 
                          });
                          setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo' });
                          setShowPropertyModal(true);
                        }}
                        variant="icon"
                        title="Editar Ficha de la Propiedad"
                      >
                        <Edit3 className="w-4 h-4" />
                      </Button>
                      {isSuper && (
                        confirmDeleteHotelId === h.id ? (
                          <div className="flex items-center gap-1 bg-danger-50 p-1 rounded-lg border border-danger-200">
                            <Button
                              onClick={() => setConfirmDeleteHotelId(null)}
                              variant="ghost" size="sm"
                            >
                              Cancelar
                            </Button>
                            <Button
                              onClick={() => {
                                onDeleteHotel(h.id);
                                setConfirmDeleteHotelId(null);
                              }}
                              variant="danger" size="sm"
                            >
                              Sí, Borrar
                            </Button>
                          </div>
                        ) : (
                          <Button
                            onClick={() => setConfirmDeleteHotelId(h.id)}
                            variant="icon"
                            title="Eliminar Propiedad"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-neutral-500 leading-normal line-clamp-3 ">{h.descripcion}</p>

                  {/* Specifics of Houses and Apartments */}
                  {h.detallesInmueble && (
                    <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3 text-micro font-medium text-neutral-600 grid grid-cols-2 gap-2 font-mono">
                      <div className="flex items-center gap-1">
                        <span>🛏️ Habitaciones:</span> <strong className="text-neutral-800 font-bold">{h.detallesInmueble.habitaciones}</strong>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>🚿 Baños:</span> <strong className="text-neutral-800 font-bold">{h.detallesInmueble.banos}</strong>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>📐 Superficie:</span> <strong className="text-neutral-800 font-bold">{h.detallesInmueble.metrosCuadrados || 'N/D'} m²</strong>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>🛋️ Amueblado:</span> <strong className="text-neutral-800 font-bold">{h.detallesInmueble.amueblado !== false ? 'Sí' : 'No'}</strong>
                      </div>
                      <div className="col-span-2 flex items-center gap-1 text-micro text-neutral-400 mt-1 pt-1 border-t border-dashed border-neutral-200 ">
                        <span>🚘 Estacionamiento:</span> <strong className="text-neutral-600 font-semibold">{h.detallesInmueble.tieneEstacionamiento ? 'Sí, privado' : 'No cuenta'}</strong>
                      </div>
                      {h.finalidad !== 'venta' && (
                        <div className="col-span-2 flex items-center gap-1 text-micro text-neutral-400 ">
                          <span>⏱️ Alquiler mínimo:</span> <strong className="text-neutral-600 font-semibold">{formatRentalMonths(getRentalMinMonths(h))}</strong>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Owner Information Card */}
                  {h.propietario && (
                    <div className="bg-teal-50/50 p-3 rounded-xl border border-teal-100 text-micro space-y-1.5 ">
                      <p className="font-bold text-teal-800 uppercase tracking-widest text-micro">Información de Contacto / Propietario</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-neutral-600 font-medium">
                        <div>
                          <span className="text-neutral-400 block text-micro uppercase">Propietario:</span>
                          <span className="text-neutral-800 font-semibold">{h.propietario.nombre}</span>
                        </div>
                        <div>
                          <span className="text-neutral-400 block text-micro uppercase">Teléfono Contacto:</span>
                          <a href={`tel:${h.propietario.telefono}`} className="text-teal-700 font-bold hover:underline font-mono">{h.propietario.telefono}</a>
                        </div>
                        <div className="sm:col-span-2 font-mono">
                          <span className="text-neutral-400 block text-micro uppercase ">Correo de Contacto:</span>
                          <code className="text-neutral-700 bg-white px-1.5 py-0.5 rounded-lg border border-neutral-200 text-micro block truncate">{h.propietario.email}</code>
                        </div>
                        {h.propietario.documento && (
                          <div className="sm:col-span-2">
                            <span className="text-neutral-400 block text-micro uppercase">Identificación (DNI/CI):</span>
                            <span className="text-neutral-800 font-mono text-micro">{h.propietario.documento}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-micro text-neutral-500 pt-3 border-t border-neutral-100 ">
                    <div>
                      <span className="text-neutral-400 font-medium">Ubicación Física:</span>
                      <p className="truncate block font-semibold text-neutral-700">{h.ubicacion}</p>
                    </div>
                    <div>
                      <span className="text-neutral-400 font-medium ">Finalidad Comercial:</span>
                      <p className="font-semibold text-teal-700 uppercase tracking-wide">
                        {h.finalidad === 'venta' ? 'Propiedad en Venta' : 'Alquiler Temporario'}
                      </p>
                    </div>
                  </div>

                  {h.finalidad !== 'venta' && canManageIcal(h.id) && (
                    <Button
                      onClick={() => setIcalTarget({ hotel: h, room: null })}
                      variant="secondary" size="sm" fullWidth
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Sincronizar calendarios</span>
                      {renderIcalStatus(h.id, null)}
                    </Button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CRUD INTERNAL ROOMS */}
      {adminTab === 'rooms' && (
        <div className="space-y-6 animate-fade-in ">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Habitaciones ({allowedRooms.length})</h4>
              <p className="mt-1 text-sm text-neutral-500">Capacidad, camas, nombres y precios de cada habitación.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                onClick={() => {
                  setAdminTab('incidents');
                }}
                variant="secondary" size="md"
              >
                <Wrench className="w-4 h-4" />
                <span>Incidencias</span>
              </Button>

              {(isSuper || activeUser.rol === 'hotel_admin') && (
                <Button
                  type="button"
                  onClick={startCreateRoom}
                  disabled={planBlocked}
                  title={planBlockedTitle}
                  variant="primary" size="md"
                >
                  <Plus className="w-4 h-4" />
                  <span>Nueva habitación</span>
                </Button>
              )}
            </div>
          </div>

          {(isSuper || allowedHotels.length > 1) && (
            <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm" id="super-admin-hotel-select-panel">
              <SelectPicker label="Establecimiento" showLabel
                id="super-admin-selected-hotel-dropdown"
                value={superAdminSelectedHotelId}
                onChange={(e) => setSuperAdminSelectedHotelId(e.target.value)}
                className="text-xs font-semibold text-neutral-700 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-xl p-3 focus:outline-none cursor-pointer w-full md:max-w-md transition-colors"
              >
                <option value="all">Mostrar todos {isSuper ? '' : 'mis'} los establecimientos ({isSuper ? rooms.length : rooms.filter(r => allowedHotels.some(ah => ah.id === r.hotelId)).length} habitaciones)</option>
                {allowedHotels.map(h => (
                  <option key={h.id} value={h.id}>{h.nombre} ({rooms.filter(r => r.hotelId === h.id).length} habitaciones registradas)
                  </option>
                ))}
              </SelectPicker>
            </div>
          )}

          <div className="bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm">
            <SelectPicker label="Ordenar por precio" showLabel
              value={adminRoomSortOrder}
              onChange={(e) => setAdminRoomSortOrder(e.target.value as 'asc' | 'desc' | '')}
              className="text-xs font-semibold text-neutral-700 bg-neutral-50 hover:bg-neutral-100 border border-neutral-200 rounded-xl px-3 py-2 focus:outline-none cursor-pointer w-full sm:w-auto transition-colors"
            >
              <option value="">Predeterminado (Número de habitación)</option>
              <option value="asc">Precio: de menor a mayor</option>
              <option value="desc">Precio: de mayor a menor</option>
            </SelectPicker>
          </div>

          <div className="space-y-3">
            {[...allowedRooms].sort((a, b) => {
              if (adminRoomSortOrder === 'asc') {
                const priceDiff = a.precio - b.precio;
                if (priceDiff !== 0) return priceDiff;
                return (a.numero || '').localeCompare(b.numero || '', undefined, { numeric: true, sensitivity: 'base' });
              }
              if (adminRoomSortOrder === 'desc') {
                const priceDiff = b.precio - a.precio;
                if (priceDiff !== 0) return priceDiff;
                return (a.numero || '').localeCompare(b.numero || '', undefined, { numeric: true, sensitivity: 'base' });
              }
              return (a.numero || '').localeCompare(b.numero || '', undefined, { numeric: true, sensitivity: 'base' });
            }).map(room => {
              const h = allowedHotels.find(ht => ht.id === room.hotelId);
              return (
                <div key={room.id} className="bg-white rounded-xl p-4 border border-neutral-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 hover:shadow-sm transition-all shadow-inner min-w-0">
                  <div className="flex gap-4 min-w-0">
                    <img
                      src={room.imagenes[0]}
                      alt="Room thumbnail"
                      // Si la foto no carga, se muestra un recuadro neutro en vez del texto alternativo
                      onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 56 56'%3E%3Crect width='56' height='56' fill='%23f1f5f9'/%3E%3Cpath d='M12 38v-9a3 3 0 0 1 3-3h26a3 3 0 0 1 3 3v9M12 38h32M16 26v-4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4' fill='none' stroke='%2394a3b8' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"; }}
                      className="w-14 h-14 object-cover rounded-lg border border-neutral-100 shrink-0 self-center"
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-micro bg-neutral-100 px-1.5 py-0.5 rounded-lg font-mono font-bold">Cuarto {room.numero}</span>
                        <span className="text-micro bg-teal-50 text-teal-700 px-1.5 py-0.5 rounded-lg font-semibold">{room.tipo}</span>
                        <span className="text-micro text-neutral-400 font-normal">Hotel: {h?.nombre || `Hotel Desconocido (${room.hotelId})`}</span>
                      </div>
                      <h5 className="font-bold text-neutral-800 text-sm mt-1">{room.nombre}</h5>
                      <p className="text-micro text-neutral-400">Capacidad: {room.capacidad} personas / Camas: {room.camas}</p>
                    </div>
                  </div>

                  {/* En el teléfono los botones pasan a otra línea en vez de salirse de la tarjeta */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-3 w-full md:w-auto justify-between md:justify-end min-w-0">
                    <div className="text-left md:text-right">
                      <span className="text-micro text-neutral-400 block font-medium">PRECIO</span>
                      <span className="font-mono font-bold text-teal-700 text-sm">${room.precio} USD</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className={`px-2 py-0.5 rounded-lg text-micro font-bold uppercase ${
                        room.estado === 'disponible' ? 'bg-success-50 text-success-700' :
                        room.estado === 'ocupado' ? 'bg-warning-50 text-warning-700' :
                        'bg-danger-50 text-danger-700 font-bold'
                      }`}>
                        {room.estado}
                      </span>

                      {h && canManageIcal(h.id) && (
                        <Button
                          type="button"
                          onClick={() => setIcalTarget({ hotel: h, room })}
                          variant="secondary" size="sm"
                          title="Sincronizar con Airbnb / Booking (iCal)"
                        >
                          <Calendar className="w-3 h-3 text-info-600" />
                          <span>Calendarios</span>
                          {renderIcalStatus(room.hotelId, room.id)}
                        </Button>
                      )}

                      <Button
                        onClick={() => {
                          setSelectedRoomForVariations(room);
                          setNewVarPrice(room.precio);
                          setNewVarDate('');
                          setNewVarMotivo('');
                          setNewVarIsWeekend(false);
                          setShowVariationsModal(true);
                        }}
                        variant="secondary" size="sm"
                      >
                        <TrendingUp className="w-3 h-3 text-teal-600" />
                        <span>Precios Variables</span>
                      </Button>

                      <Button
                        onClick={() => {
                          setEditingRoom({ ...room });
                          setOriginalRoomStatus(room.estado);
                          setRoomStatusChangeReason("");
                          setShowRoomModal(true);
                        }}
                        variant="ghost" size="sm"
                      >
                        Editar
                      </Button>
                      {isSuper && (
                        confirmDeleteRoomId === room.id ? (
                          <div className="flex items-center gap-1 bg-danger-50 p-1 rounded-lg border border-danger-100">
                            <Button
                              onClick={() => setConfirmDeleteRoomId(null)}
                              variant="ghost" size="sm"
                            >
                              Cancelar
                            </Button>
                            <Button
                              onClick={() => {
                                onDeleteRoom(room.id);
                                setConfirmDeleteRoomId(null);
                              }}
                              variant="danger" size="sm"
                            >
                              Sí, Borrar
                            </Button>
                          </div>
                        ) : (
                          <Button
                            onClick={() => setConfirmDeleteRoomId(room.id)}
                            variant="ghost" size="sm" className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          >
                            Borrar
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* USER MANAGEMENT & CHANGE ROLE CAPABILITIES */}
      {adminTab === 'users' && (
        <div className="space-y-6 animate-fade-in">
          <div className="min-w-0">
            <h4 className="text-lg font-bold leading-tight text-brand-navy1">Usuarios y roles</h4>
            <p className="mt-1 text-sm text-neutral-500">Consulta los usuarios registrados y cambia su rol.</p>
          </div>

          <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-neutral-500">
                <thead>
                  <tr className="border-b border-neutral-100 bg-neutral-50 text-neutral-400 uppercase tracking-wider text-micro">
                    <th className="py-3 px-4">Usuario</th>
                    <th className="py-3 px-4">Contacto</th>
                    <th className="py-3 px-4">Cédula / Identificación</th>
                    <th className="py-3 px-4">Estado Cuenta</th>
                    <th className="py-3 px-4 text-center">Rol del Sistema</th>
                    <th className="py-3 px-4 text-left">Hotel Enlazado</th>
                    <th className="py-3 px-4 text-right">Acción Rol / Seguridad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {allowedUsers.map(u => {
                    const isSelf = u.id === activeUser.id;
                    return (
                      <tr key={u.id} className={isSelf ? 'bg-neutral-50/50' : ''}>
                        <td className="py-3 px-4 font-semibold text-neutral-800 flex items-center gap-2">
                          <img src={u.avatar} alt="User profile" className="w-8 h-8 rounded-full border border-neutral-200 shrink-0" />
                          <div>
                            <span>{u.nombre} {u.apellido}</span>
                            {isSelf && <span className="text-micro bg-neutral-900 text-white font-normal ml-2 py-0.5 px-1.5 rounded-lg uppercase">Usted</span>}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="block text-neutral-700">{u.email}</span>
                          <span className="text-micro text-neutral-400 font-mono">{u.telefono}</span>
                        </td>
                        <td className="py-3 px-4 font-mono">{u.documento}</td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => !isSelf && onToggleUserStatus(u.id)}
                            className={`flex items-center gap-1 font-semibold text-micro uppercase cursor-pointer ${
                              u.estado === 'activo' ? 'text-success-600' : 'text-neutral-400'
                            }`}
                          >
                            <span>{u.estado}</span>
                            {!isSelf && (u.estado === 'activo' ? <ToggleRight className="w-4 h-4 text-teal-600" /> : <ToggleLeft className="w-4 h-4 text-neutral-400" />)}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`px-2 py-0.5 rounded-lg text-micro font-bold uppercase ${
                            u.rol === 'super_admin' ? 'bg-danger-50 text-danger-700 border border-danger-100' :
                            u.rol === 'hotel_admin' ? 'bg-warning-50 text-warning-700 border border-warning-100' :
                            u.rol === 'recepcionista' ? 'bg-info-50 text-info-700 border border-info-100' :
                            'bg-success-50 text-success-700 border border-success-100'
                          }`}>
                            {u.rol}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-left">
                          {u.rol === 'super_admin' ? (
                            <span className="text-micro text-neutral-400 italic">Todos / Global</span>
                          ) : !isSuper ? (
                            <div className="flex flex-wrap gap-1">
                              {hotels.filter(h => h.id === u.hotelId || (u.hotelIds && u.hotelIds.includes(h.id))).map(h => (
                                <span key={h.id} className="text-micro font-semibold text-neutral-600 bg-neutral-100 px-1.5 py-0.5 rounded-lg">
                                  {h.nombre}
                                </span>
                              ))}
                              {(!u.hotelId && (!u.hotelIds || u.hotelIds.length === 0)) && (
                                <span className="text-micro text-neutral-400 italic">Ninguno / Libre</span>
                              )}
                            </div>
                          ) : (
                            <div className="relative inline-block text-left w-full max-w-[150px]">
                              <button
                                type="button"
                                onClick={() => setActiveUserDropdown(activeUserDropdown === u.id ? null : u.id)}
                                className="w-full flex items-center justify-between gap-1.5 bg-white border border-neutral-200 rounded-lg text-micro font-semibold py-1 px-1.5 focus:outline-none cursor-pointer hover:bg-neutral-50 hover:border-neutral-300 transition-colors"
                              >
                                <span className="truncate text-left max-w-[110px]">
                                  {(() => {
                                    const linked = hotels.filter(h => h.id === u.hotelId || (u.hotelIds && u.hotelIds.includes(h.id)));
                                    if (linked.length === 0) return 'Ninguno / Libre';
                                    if (linked.length === 1) return linked[0].nombre;
                                    return `${linked.length} Hoteles`;
                                  })()}
                                </span>
                                <svg 
                                  className="w-3 h-3 text-neutral-400 shrink-0" 
                                  xmlns="http://www.w3.org/2000/svg" 
                                  viewBox="0 0 20 20" 
                                  fill="currentColor"
                                >
                                  <path 
                                    fillRule="evenodd" 
                                    d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" 
                                    clipRule="evenodd" 
                                  />
                                </svg>
                              </button>
                              
                              {activeUserDropdown === u.id && (
                                <>
                                  {/* Responsive Backdrop: backdrop-blur on mobile, transparent on desktop */}
                                  <div 
                                    className="fixed inset-0 md:absolute md:inset-0 z-30 bg-neutral-900/40 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none cursor-pointer" 
                                    onClick={() => setActiveUserDropdown(null)}
                                  />
                                  
                                  {/* Modal / Popover container */}
                                  <div className="fixed inset-x-4 top-1/2 -translate-y-1/2 md:translate-y-0 md:top-auto md:absolute md:right-0 md:left-0 mt-1 w-auto max-w-sm md:w-56 bg-white border border-neutral-200 rounded-xl md:rounded-lg shadow-xl md:shadow-xl z-40 p-4 md:p-2 space-y-3 md:space-y-1 max-h-[70vh] md:max-h-48 overflow-y-auto mx-auto md:mx-0">
                                    <div className="flex items-center justify-between px-1">
                                      <span className="text-xs md:text-micro text-neutral-800 md:text-neutral-400 font-bold uppercase">
                                        Vincular Hoteles
                                      </span>
                                      {/* Close icon ONLY on mobile */}
                                      <Button 
                                        type="button"
                                        onClick={() => setActiveUserDropdown(null)}
                                        variant="icon" className="md:hidden"
                                      >
                                        <X className="w-4 h-4" />
                                      </Button>
                                    </div>

                                    <div className="h-[1px] bg-neutral-100 my-1" />

                                    <div className="space-y-1 max-h-[40vh] md:max-h-36 overflow-y-auto">
                                      {hotels.map(h => {
                                        // Admin de hotel: sus propiedades son las que tiene como dueño
                                        const userHotelIds = u.rol === 'hotel_admin' ? ownedHotelIds(u, hotels) : [u.hotelId, ...(u.hotelIds || [])].filter(Boolean) as string[];
                                        const isChecked = userHotelIds.includes(h.id);
                                        return (
                                          <label 
                                            key={h.id} 
                                            className="flex items-center gap-3 md:gap-2 px-3 py-2.5 md:px-2 md:py-1.5 hover:bg-neutral-50 rounded-lg cursor-pointer text-xs md:text-micro font-semibold text-neutral-700 hover:text-neutral-900 transition-colors"
                                          >
                                            <input
                                              type="checkbox"
                                              checked={!!isChecked}
                                              onChange={() => {
                                                const currentIds = userHotelIds;
                                                let nextIds: string[];
                                                if (isChecked) {
                                                  nextIds = currentIds.filter(id => id !== h.id);
                                                } else {
                                                  nextIds = [...currentIds, h.id];
                                                }
                                                if (onUpdateUserHotels) {
                                                  onUpdateUserHotels(u.id, nextIds);
                                                } else {
                                                  onUpdateUserHotel(u.id, nextIds[0] || undefined);
                                                }
                                              }}
                                              className="rounded-lg border-neutral-300 text-teal-600 focus:ring-teal-500 w-4.5 h-4.5 md:w-3.5 md:h-3.5 cursor-pointer"
                                            />
                                            <span className="truncate" title={h.nombre}>{h.nombre}</span>
                                          </label>
                                        );
                                      })}
                                      {hotels.length === 0 && (
                                        <div className="text-micro md:text-micro text-neutral-400 italic p-1.5 text-center">No hay hoteles creados</div>
                                      )}
                                    </div>

                                    {/* Done button ONLY on mobile to close selection window */}
                                    <div className="md:hidden pt-2 border-t border-neutral-100">
                                      <Button
                                        type="button"
                                        onClick={() => setActiveUserDropdown(null)}
                                        variant="primary" size="md" className="w-full"
                                      >
                                        Aceptar
                                      </Button>
                                    </div>
                                  </div>
                                </>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-2">
                            <SelectPicker label="Rol del usuario" size="sm"
                              value={u.rol}
                              disabled={isSelf || (!isSuper && u.hotelId !== myHotelId)} // Restricted to same hotel or if self edit
                              onChange={(e) => onUpdateUserRole(u.id, e.target.value as UserRole)}
                              className="bg-white border border-neutral-200 rounded-lg text-micro font-semibold py-1 px-1.5 focus:outline-none cursor-pointer disabled:bg-neutral-100 disabled:cursor-not-allowed"
                            >
                              {isSuper && <option value="super_admin">Super Admin</option>}
                              <option value="hotel_admin">Hotel Admin</option>
                              <option value="recepcionista">Recepcionista</option>
                              <option value="cliente">Cliente</option>
                            </SelectPicker>


                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* SYSTEM SECURITY & ACTIVITY TIMELINE LOGS */}
      {adminTab === 'logs' && (
        <div className="space-y-6 animate-fade-in">
          
          {/* ⭐ PANEL DE OPINIONES Y VALORACIONES DE ESTANCIAS */}
          <div className="space-y-4">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Opiniones de huéspedes</h4>
              <p className="mt-1 text-sm text-neutral-500">Calificaciones que dejan los huéspedes al terminar su estadía.</p>
            </div>

            {reviews.length === 0 ? (
              <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center text-neutral-500 text-xs">
                <Star className="w-8 h-8 text-neutral-300 mx-auto mb-2" />
                <p className="font-semibold text-neutral-400">Ninguna valoración enviada por huéspedes aún.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {reviews
                  .filter((r: any) => activeUser.rol === 'super_admin' || r.hotelId === activeUser.hotelId)
                  .map((rev: any) => {
                    const hotel = hotels.find((h: any) => h.id === rev.hotelId);
                    return (
                      <div key={rev.id} className="bg-white rounded-2xl p-4 border border-neutral-200 shadow-sm flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex justify-between items-start gap-2">
                            <div>
                              <span className="text-micro font-bold text-teal-800 bg-teal-50 border border-teal-100 px-1.5 py-0.5 rounded-lg uppercase tracking-wider font-mono">
                                {hotel?.nombre || 'Hotel'}
                              </span>
                              <h5 className="font-semibold text-neutral-800 text-xs mt-1.5 leading-none">{rev.userName || 'Cliente'}</h5>
                              <span className="text-micro text-neutral-400 font-mono italic">{rev.fecha}</span>
                            </div>

                            <div className="flex gap-0.5 shrink-0">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <Star 
                                  key={i} 
                                  className={`w-3 h-3 ${
                                    i < rev.rating ? 'text-warning-500 fill-current' : 'text-neutral-200'
                                  }`} 
                                />
                              ))}
                            </div>
                          </div>

                          <p className="text-xs text-neutral-600 leading-relaxed italic bg-neutral-50/50 p-2.5 rounded-xl border border-neutral-100/70">
                            "{rev.comentario || 'Sin comentario escrito.'}"
                          </p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>

          {isSuper && (
            <>
              <div className="h-[1.5px] bg-neutral-100 my-8" />

              {/* HISTORIAL CRONOLÓGICO */}
              <div className="min-w-0">
                <h4 className="text-lg font-bold leading-tight text-brand-navy1">Bitácora de actividad</h4>
                <p className="mt-1 text-sm text-neutral-500">Inicios de sesión, cambios y check-ins registrados en la plataforma.</p>
              </div>

              <div className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-sm max-h-96 overflow-y-auto space-y-3 font-mono text-xs mt-4">
                {allowedLogs.map((log: any) => (
                  <div key={log.id} className="p-3 bg-neutral-50 rounded-xl border border-neutral-100 flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-micro text-neutral-400">{new Date(log.timestamp).toLocaleTimeString()}</span>
                        <span className="text-micro uppercase font-bold text-teal-700 ">{log.action}</span>
                        <span className="text-micro bg-white border border-neutral-200 rounded-lg px-1 text-neutral-500 ">{log.role}</span>
                      </div>
                      <p className="text-xs text-neutral-700 mt-1 ">{log.detalles}</p>
                    </div>
                    <span className="text-micro text-neutral-500 font-bold self-start sm:self-center">Operado por {log.user}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* CONTROL DE RESERVAS GENERAL TAB */}
      {adminTab === 'reservations' && (
        <div className="space-y-6 animate-fade-in text-xs">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Reservas</h4>
              <p className="mt-1 text-sm text-neutral-500">
                {isSuper
                  ? 'Todas las reservas: activas, canceladas y ocultas por los huéspedes.'
                  : 'Reservas de tu establecimiento.'}
              </p>
            </div>
          </div>

          {/* Interactive room reservation calendar */}
          <div className="animate-fade-in duration-300">
            <RoomReservationCalendar
              hotels={hotels}
              rooms={rooms}
              reservations={reservations}
              users={users}
              activeUser={activeUser}
              onUpdateRoomStatus={onUpdateRoomStatus}
              roomPriceVariations={roomPriceVariations}
              externalBlocks={externalBlocks}
            />
          </div>

          {/* RESERVATIONS FILTERS BAR */}
          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="text-micro font-semibold text-neutral-500 block mb-1">Buscar por Huésped o Código:</label>
              <input
                type="text"
                value={searchResQuery}
                onChange={(e) => setSearchResQuery(e.target.value)}
                placeholder="Nombre, email, documento o ID reserva..."
                className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg focus:outline-none"
              />
            </div>

            <div>
              <label className="text-micro font-semibold text-neutral-500 block mb-1">Filtrar por Estado:</label>
              <SelectPicker label="Filtrar por Estado"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg bg-white focus:outline-none cursor-pointer"
              >
                <option value="todos">Todos los Estados</option>
                <option value="pendiente">Pendiente</option>
                <option value="confirmada">Confirmada</option>
                <option value="ocupada">Ocupada</option>
                <option value="finalizada">Finalizada</option>
                <option value="cancelada">Cancelada</option>
                <option value="eliminadas">Eliminadas del Historial por Cliente</option>
              </SelectPicker>
            </div>

            {(isSuper || allowedHotels.length > 1) && (
              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1 font-mono">Filtrar por Establecimiento:</label>
                <SelectPicker label="Filtrar por Establecimiento"
                  value={resHotelFilter}
                  onChange={(e) => setResHotelFilter(e.target.value)}
                  className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg bg-white focus:outline-none cursor-pointer font-semibold text-neutral-700"
                >
                  <option value="todos">{isSuper ? 'Todos los Hoteles' : 'Todos mis Establecimientos'}</option>
                  {allowedHotels.map(h => (
                    <option key={h.id} value={h.id}>{h.nombre}</option>
                  ))}
                </SelectPicker>
              </div>
            )}
          </div>

          {/* TABLE OF RESERVATIONS */}
          <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-sm">
            <div className="flex items-center gap-2 px-4 py-2.5 bg-teal-50/60 border-b border-teal-100 text-micro text-teal-900">
              <span className="w-5 h-5 shrink-0 rounded-lg bg-teal-600 text-white flex items-center justify-center">
                <Download className="w-3 h-3" />
              </span>
              <span>Haz clic en el <strong>ID de la reserva</strong> para ver, descargar o imprimir su prefactura.</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-neutral-50 border-b border-neutral-100 text-neutral-500 font-bold uppercase text-micro">
                    <th className="p-4">ID Reserva</th>
                    <th className="p-4">Huésped / Datos</th>
                    <th className="p-4">Establecimiento & Suite</th>
                    <th className="p-4">Periodo de Estancia</th>
                    <th className="p-4">Estado</th>
                    <th className="p-4">Historial de Cliente</th>
                    <th className="p-4 text-right">Controles</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {paginatedReservations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-neutral-400">
                        No se encontraron registros de reservación coincidentes con los filtros seleccionados.
                      </td>
                    </tr>
                  ) : (
                    paginatedReservations.map(res => {
                      const guest = users.find(u => u.id === res.guestId);
                      const hotelInfo = hotels.find(h => h.id === res.hotelId);
                      const roomInfo = rooms.find(r => r.id === res.roomId);

                      return (
                        <tr key={res.id} className="hover:bg-neutral-50/40 transition-colors">
                          <td className="p-4">
                            <button
                              type="button"
                              onClick={() => setPreviewingRes(res)}
                              className="group inline-flex items-center gap-1.5 font-mono font-bold text-neutral-800 hover:text-teal-700 cursor-pointer transition-colors text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg whitespace-nowrap"
                              title="Ver, descargar o imprimir la prefactura"
                              aria-label={`Ver y descargar la prefactura de la reserva ${res.id}`}
                            >
                              <span className="w-6 h-6 shrink-0 rounded-lg bg-teal-50 text-teal-700 border border-teal-100 flex items-center justify-center group-hover:bg-teal-600 group-hover:text-white group-hover:border-teal-600 transition-colors">
                                <Download className="w-3.5 h-3.5" />
                              </span>
                              <span className="group-hover:underline">{res.id}</span>
                            </button>
                          </td>
                          <td className="p-4 space-y-0.5">
                            <span className="font-semibold text-neutral-900 block">
                              {guest ? `${guest.nombre} ${guest.apellido}` : 'Huésped Registrado'}
                            </span>
                            <span className="text-micro text-neutral-400 block font-mono">Email: {guest?.email || 'N/D'}</span>
                            <span className="text-micro text-neutral-400 block font-mono">Doc: {guest?.documento || 'N/D'}</span>
                          </td>
                          <td className="p-4 space-y-0.5">
                            <span className="font-semibold text-neutral-800 block">{hotelInfo?.nombre || 'Establecimiento Roomia'}</span>
                            <span className="text-micro text-teal-700 font-medium block">Suite N° {roomInfo?.numero || 'S/N'} ({roomInfo?.nombre})</span>
                          </td>
                          <td className="p-4 space-y-0.5">
                            <span className="block font-medium text-neutral-700">{res.fechaEntrada} ➜ {res.fechaSalida}</span>
                            <span className="block text-micro font-mono font-bold text-neutral-500 flex flex-col">
                              <span>Monto Total: ${res.total?.toFixed(2) || '0.00'} USD</span>
                              {res.montoPagado !== undefined && res.montoPagado > 0 && (
                                <span className="text-success-700 text-micro">Abonado: ${res.montoPagado.toFixed(2)} USD</span>
                              )}
                              {res.montoPendiente !== undefined && res.montoPendiente > 0 && (
                                <span className="text-danger-600 text-micro">Pendiente: ${res.montoPendiente.toFixed(2)} USD</span>
                              )}
                              {res.checkedInAt && <span className="text-success-700 text-micro">Check-In: {res.checkedInAt}</span>}
                              {res.checkedOutAt && <span className="text-neutral-500 text-micro">Check-Out: {res.checkedOutAt}</span>}
                            </span>
                          </td>
                          <td className="p-4">
                            <div className="space-y-1">
                              <span className={`px-2.5 py-0.5 rounded-full text-micro font-black uppercase inline-block border ${
                                res.estado === 'confirmada' ? 'bg-success-50 text-success-700 border-success-100' :
                                res.estado === 'pendiente' ? 'bg-warning-50 text-warning-600 border-warning-100' :
                                res.estado === 'ocupada' ? 'bg-info-50 text-info-700 border-info-100' :
                                res.estado === 'finalizada' ? 'bg-neutral-100 text-neutral-600 border-neutral-200' :
                                'bg-danger-50 text-danger-700 border-danger-100'
                              }`}>
                                {res.estado}
                              </span>
                              {res.modificadoPor && (
                                <span className="block text-micro text-warning-700 font-medium truncate max-w-[150px]">
                                  ✎ {res.modificadoPor}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-4">
                            {res.eliminadaPorCliente ? (
                              <span className="inline-flex items-center gap-1 bg-danger-100 text-danger-700 border border-danger-200 px-2 py-0.5 rounded-full text-micro font-bold">
                                Ocultada (Filtro Historial Guest)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 bg-neutral-100 text-neutral-600 border border-neutral-200 px-2 py-0.5 rounded-full text-micro font-bold">
                                Visible para Huésped
                              </span>
                            )}
                          </td>
                          <td className="p-4 text-right whitespace-nowrap">
                            <Button
                              onClick={() => {
                                setSelectedResToEdit(res);
                                setNewResStatus(res.estado);
                                setStatusChangeMessage(res.mensajeCambio || "");
                                setShowResStatusModal(true);
                              }}
                              variant="primary" size="sm" className="inline-block"
                            >
                              Cambiar Estado
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* GESTIÓN DE REEMBOLSOS Y POLÍTICAS DE CANCELACIÓN TAB */}
      {adminTab === 'refunds' && (
        <div className="space-y-6 animate-fade-in text-xs ">
          
          {/* Header Info */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Reembolsos y cancelaciones</h4>
              <p className="mt-1 text-sm text-neutral-500">
                Cancela reservas y calcula el reembolso según los días de anticipación y las políticas del hotel.
              </p>
            </div>
          </div>

          {/* POLICIES CARDS */}
          <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
            <div className="flex items-center gap-2 border-b border-neutral-100 pb-2">
              <Percent className="w-4 h-4 text-teal-600" />
              <h5 className="font-bold text-neutral-800 text-xs">Políticas de Cancelación Establecidas</h5>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-micro">
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                <span className="font-bold text-success-700 block">🟢 &gt;= 15 días de anticipación:</span>
                <span className="text-neutral-500 text-micro">Reembolso del <strong className="text-neutral-800 font-bold">100%</strong> de lo abonado. Cancelación temprana sin costo administrativo.</span>
              </div>
              
              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                <span className="font-bold text-info-700 block">🔵 7 a 14 días de anticipación:</span>
                <span className="text-neutral-500 text-micro">Reembolso del <strong className="text-neutral-800 font-bold">50%</strong> de lo abonado. Retención por bloqueo de habitación.</span>
              </div>

              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                <span className="font-bold text-warning-700 block">🟡 3 a 6 días de anticipación:</span>
                <span className="text-neutral-500 text-micro">Reembolso del <strong className="text-neutral-800 font-bold">20%</strong> de lo abonado. Penalidad moderada por cancelación corta.</span>
              </div>

              <div className="p-3 bg-neutral-50 rounded-xl border border-neutral-100">
                <span className="font-bold text-danger-700 block">🔴 Menos de 3 días / No-Show:</span>
                <span className="text-neutral-500 text-micro">Reembolso del <strong className="text-neutral-800 font-bold">0%</strong>. No aplica devolución de dinero por cancelación tardía.</span>
              </div>
            </div>

            <div className="bg-warning-50 p-3 rounded-xl border border-warning-200 flex flex-col gap-2 text-warning-800 text-micro leading-relaxed">
              <div className="flex gap-2.5">
                <AlertCircle className="w-4 h-4 text-warning-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Política de Reembolsos por Abonos:</strong> El reembolso se calcula como un porcentaje (100%, 50% o 20%) aplicado directamente sobre el <strong>monto total abonado/pagado</strong> por el huésped (ya sea abono parcial del 20% o pago total del 100%), según los días de anticipación con que solicite la cancelación.
                </div>
              </div>
              <div className="flex gap-2.5 border-t border-warning-200/50 pt-2 mt-1">
                <AlertCircle className="w-4 h-4 text-warning-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">Regla Importante de Pago Pendiente:</strong> Si la reservación se encuentra en estado <strong className="font-bold uppercase">Pendiente de Pago</strong> (sin abono verificado), pasa únicamente a <strong className="font-bold uppercase">Cancelada</strong> y no aplica a ningún reembolso, ya que no se ha registrado abono ni pago al administrador.
                </div>
              </div>
            </div>
          </div>

          {/* FILTER BAR & LIST */}
          <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden space-y-4 p-5">
            <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
              <h5 className="text-sm font-bold text-brand-navy1">Reservaciones registradas</h5>
              
              <div className="flex flex-wrap items-center gap-3">
                {/* Search input */}
                <input
                  type="search"
                  value={refundSearch}
                  onChange={(e) => setRefundSearch(e.target.value)}
                  placeholder="Buscar huésped o código"
                  aria-label="Buscar reservaciones"
                  className="text-xs border border-neutral-200 px-3 py-2 rounded-xl focus-brand w-full sm:w-52"
                />

                {/* Hotel Filter */}
                {isSuper && (
                  <SelectPicker label="Establecimiento" size="sm"
                    value={refundHotelFilter}
                    onChange={(e) => setRefundHotelFilter(e.target.value)}
                    className="text-xs border border-neutral-200 px-3 py-2 rounded-xl bg-white focus:outline-none cursor-pointer"
                  >
                    <option value="todos">Todos los establecimientos</option>
                    {allowedHotels.map(h => (
                      <option key={h.id} value={h.id}>{h.nombre}</option>
                    ))}
                  </SelectPicker>
                )}

                <Button
                  onClick={downloadRefundsPdf}
                  loading={downloadingRefunds}
                  disabled={refundRows.length === 0}
                  title={refundRows.length === 0 ? 'No hay reservaciones para descargar' : 'Descargar la lista en PDF'}
                  variant="secondary" size="sm"
                >
                  {!downloadingRefunds && <Download className="w-3.5 h-3.5" />}
                  <span>Descargar PDF</span>
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto border border-neutral-100 rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-neutral-50 text-micro font-bold text-neutral-500 uppercase border-b border-neutral-100">
                    <th className="p-3">Código / Huésped</th>
                    <th className="p-3">Establecimiento</th>
                    <th className="p-3">Fecha Reserva</th>
                    <th className="p-3">Estado Actual</th>
                    <th className="p-3">Monto Total</th>
                    <th className="p-3 text-center">Días de Anticipación</th>
                    <th className="p-3">Diagnóstico Reembolso</th>
                    <th className="p-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {(() => {
                    const filtered = refundRows;

                    if (filtered.length === 0) {
                      return (
                        <tr>
                          <td colSpan={8} className="p-8 text-center text-neutral-400 text-xs italic">
                            No se encontraron reservaciones canceladas con reembolsos pendientes por procesar.
                          </td>
                        </tr>
                      );
                    }

                    return filtered.map(res => {
                      const guest = users.find(u => u.id === res.guestId);
                      const guestName = guest ? `${guest.nombre} ${guest.apellido}` : 'Huésped Particular';
                      const hotel = hotels.find(h => h.id === res.hotelId);
                      const roomObj = rooms.find(r => r.id === res.roomId);
                      
                      const daysAnticipacion = getDaysDiff(res.fechaEntrada, simulatedRequestDate);
                      const diag = getRefundCategory(res, simulatedRequestDate);
                      const montoAbonado = res.montoPagado !== undefined ? res.montoPagado : res.total;
                      const refundAmount = ((diag.percent * montoAbonado) / 100).toFixed(2);

                      return (
                        <tr key={res.id} className="hover:bg-neutral-50/50 transition-colors text-neutral-800">
                          <td className="p-3">
                            <span className="font-mono font-bold text-neutral-800 block text-micro">{res.id}</span>
                            <span className="text-neutral-400 text-micro">{guestName}</span>
                          </td>
                          <td className="p-3">
                            <span className="font-semibold text-neutral-700 block">{hotel?.nombre || 'Desconocido'}</span>
                            <span className="text-neutral-400 text-micro">Hab N° {roomObj?.numero || 'S/N'}</span>
                          </td>
                          <td className="p-3 whitespace-nowrap">
                            <span className="font-semibold block">{res.fechaEntrada}</span>
                            <span className="text-micro text-neutral-400">al {res.fechaSalida}</span>
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 text-micro bg-danger-50 text-danger-700 border border-danger-200 rounded-lg font-bold uppercase">Cancelada</span>
                          </td>
                          <td className="p-3">
                            <span className="font-bold text-neutral-800 block">${res.total} USD</span>
                            {res.montoPagado !== undefined && (
                              <span className="text-micro text-success-700 block font-medium">Abonado: ${res.montoPagado} USD</span>
                            )}
                          </td>
                          <td className="p-3 text-center">
                            <span className={`font-mono font-bold text-xs ${daysAnticipacion < 3 ? 'text-danger-600' : daysAnticipacion < 15 ? 'text-warning-600' : 'text-success-600'}`}>
                              {daysAnticipacion} {daysAnticipacion === 1 ? 'día' : 'días'}
                            </span>
                          </td>
                          <td className="p-3">
                            <div className="space-y-1">
                              <span className={`px-2 py-0.5 rounded-lg text-micro font-bold border ${diag.color} inline-block`}>
                                {diag.label}
                              </span>
                              <span className="text-micro text-neutral-500 block leading-tight">{diag.desc}</span>
                              <span className="text-micro text-teal-600 font-extrabold block">Reembolso calculado: ${refundAmount} USD ({diag.percent}%)</span>
                            </div>
                          </td>
                          <td className="p-3 text-right whitespace-nowrap">
                            {(res.mensajeCambio || '').includes('REEMBOLSO_PAGADO') ? (
                              <span className="px-2.5 py-1 text-micro bg-success-100 text-success-800 border border-success-200 rounded-lg font-bold">✓ DEVUELTO AL HUÉSPED</span>
                            ) : (
                              <Button
                                type="button"
                                onClick={() => {
                                  if (confirm(`¿Confirmar que se ha efectuado y enviado el reembolso de $${refundAmount} USD al huésped ${guestName}?`)) {
                                    if (onUpdateReservationStatus) {
                                      onUpdateReservationStatus(
                                        res.id,
                                        'cancelada',
                                        activeUser.nombre,
                                        activeUser.rol,
                                        `${res.mensajeCambio || ''} | REEMBOLSO_PAGADO`
                                      );
                                      notify.success("Reembolso registrado en el historial de la reserva.");
                                    }
                                  }
                                }}
                                variant="primary" size="sm"
                              >
                                Pagar Reembolso
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 🛠️ GESTIÓN DE INCIDENCIAS MÓDULO ADICIONAL DEL PANEL */}
      {adminTab === 'incidents' && (
        <div className="space-y-6 animate-fade-in ">
          
          {/* Header of incidents tab */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h4 className="text-lg font-bold leading-tight text-brand-navy1">Incidencias</h4>
              <p className="mt-1 text-sm text-neutral-500">Reporta y sigue los arreglos y novedades de cada habitación.</p>
            </div>
            <div className="w-full sm:w-72 min-w-0">
              <SelectPicker label="Establecimiento" showLabel className="w-full"
                value={incidentHotelFilter}
                onChange={(e) => {
                  setIncidentHotelFilter(e.target.value);
                  setIncidentRoomId('');
                }}
              >
                <option value="todos">Todos los establecimientos</option>
                {allowedHotels.map(h => (
                  <option key={h.id} value={h.id}>{h.nombre}</option>
                ))}
              </SelectPicker>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            
            {/* Columna Izquierda: Reportar Nueva Incidencia (2/5 size) */}
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                <h5 className="font-bold text-neutral-800 text-xs uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2.5 h-2.5 bg-teal-500 rounded-full animate-ping"></span>
                  Reportar Nueva Novedad / Avería
                </h5>
                <p className="text-xs text-neutral-500 leading-relaxed">
                  {incidentFilterProperty
                    ? 'Registre un daño técnico o avería de la propiedad. Quedará en la bitácora de incidencias del establecimiento.'
                    : <>Registre un daño técnico o avería operativa. En habitaciones de hotel, esto transicionará automáticamente el aposento a estado de <strong className="text-neutral-800 font-bold">Mantenimiento</strong> en los tableros del staff.</>}
                </p>

                <div className="space-y-4 pt-2">
                  {incidentFilterProperty ? (
                    // Propiedad (casa/departamento): se alquila completa, la incidencia es de toda la propiedad
                    <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <Home className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="text-xs font-bold text-neutral-800 truncate">{incidentFilterProperty.nombre}</span>
                        <span className="ml-auto text-micro font-bold uppercase px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-100">
                          {incidentFilterProperty.tipoEstablecimiento === 'casa' ? 'Casa' : 'Departamento'}
                        </span>
                      </div>
                      {incidentFilterProperty.ubicacion && (
                        <p className="text-micro text-neutral-500">{incidentFilterProperty.ubicacion}</p>
                      )}
                      <p className="text-micro text-neutral-400">La incidencia se registrará para toda la propiedad.</p>
                    </div>
                  ) : (
                  <div>
                    <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1.5">
                      {incidentHotelFilter === 'todos' ? 'Habitación o Propiedad Afectada:' : 'Seleccionar Habitación Afectada:'}
                    </label>
                    <SelectPicker label="Habitación o propiedad afectada"
                      value={incidentRoomId}
                      onChange={(e) => setIncidentRoomId(e.target.value)}
                      className="w-full text-xs border border-neutral-200 p-3 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-neutral-900 cursor-pointer text-neutral-800 font-medium shadow-sm"
                    >
                      <option value="">{incidentHotelFilter === 'todos' ? 'Selecciona una habitación o propiedad' : 'Selecciona una habitación'}</option>
                      {incidentHotelFilter === 'todos' && allowedHotels.some(isPropertyEstablishment) && (
                        <optgroup label="Propiedades (completas)">
                          {allowedHotels.filter(isPropertyEstablishment).map(h => (
                            <option key={h.id} value={`prop:${h.id}`}>{h.nombre}</option>
                          ))}
                        </optgroup>
                      )}
                      <optgroup label="Habitaciones">
                        {allowedRooms
                          .filter(r => incidentHotelFilter === 'todos' || r.hotelId === incidentHotelFilter)
                          .filter(r => !allowedHotels.some(h => h.id === r.hotelId && isPropertyEstablishment(h)))
                          .map(r => (
                            <option key={r.id} value={r.id}>
                             Habitación N° {r.numero} - {r.nombre} ({r.estado.toUpperCase()})
                            </option>
                          ))}
                      </optgroup>
                    </SelectPicker>
                  </div>
                  )}

                  <div>
                    <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1.5">Descripción Detallada del Incidente:</label>
                    <textarea
                      rows={5}
                      value={incidentDesc}
                      onChange={(e) => setIncidentDesc(e.target.value)}
                      placeholder="Especifique el daño técnico. Ej: Fuga de agua en el baño principal, aire acondicionado inoperativo, cerradura electrónica descargada..."
                      className="w-full text-xs border border-neutral-200 p-3 rounded-lg focus:outline-none focus:ring-1 focus:ring-neutral-900 placeholder-neutral-400 bg-white text-neutral-800 shadow-sm"
                    ></textarea>
                  </div>

                  <Button
                    type="button"
                    onClick={() => {
                      // Propiedad: por el filtro o elegida en la lista ("prop:<id>")
                      const propertyTarget = incidentFilterProperty
                        || (incidentRoomId.startsWith('prop:') ? allowedHotels.find(h => h.id === incidentRoomId.slice(5)) : undefined);
                      if (!propertyTarget && !incidentRoomId) {
                        notify.warning("Selecciona la habitación o propiedad afectada.");
                        return;
                      }
                      if (!incidentDesc.trim()) {
                        notify.warning("Escribe los detalles o el motivo de la incidencia.");
                        return;
                      }
                      if (propertyTarget) {
                        onAddLog?.('Incidencia Registrada', `Propiedad "${propertyTarget.nombre}": ${incidentDesc.trim()}`);
                        notify.success(`Incidencia registrada para la propiedad ${propertyTarget.nombre}.`);
                        setIncidentDesc('');
                        setIncidentRoomId('');
                        return;
                      }
                      const target = rooms.find(r => r.id === incidentRoomId);
                      if (!target) return;

                      if (onUpdateRoomStatus) {
                        onUpdateRoomStatus(incidentRoomId, 'mantenimiento', activeUser.nombre, activeUser.rol, incidentDesc);
                        notify.success(`Incidencia reportada. La habitación N° ${target.numero} pasó a mantenimiento.`);
                        setIncidentDesc('');
                        setIncidentRoomId('');
                      }
                    }}
                    variant="primary" size="md" className="w-full"
                  >
                    Registrar en Bitácora de Mantenimiento
                  </Button>
                </div>
              </div>
            </div>

            {/* Columna Derecha: Historial/Bitácora de Incidencias (3/5 size) */}
            <div className="lg:col-span-3 space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-neutral-200 shadow-sm space-y-4 flex flex-col min-h-[450px]">
                <div className="flex justify-between items-center pb-2 border-b border-neutral-100">
                  <h5 className="font-bold text-neutral-800 text-xs uppercase tracking-wider flex items-center gap-2">
                    <ClipboardList className="w-4 h-4 text-brand-navy1" />
                    <span>Bitácora Histórica de Incidencias</span>
                  </h5>
                  <span className="text-micro font-mono text-neutral-400 font-bold bg-neutral-100 px-2 py-0.5 rounded-lg">
                    Total en Historial: {allowedLogs.filter(log => {
                      const detailsLower = (log.detalles || '').toLowerCase();
                      const actionLower = (log.action || '').toLowerCase();
                      const isIncident = actionLower.includes('incidencia') || detailsLower.includes('incidencia') || (detailsLower.includes('mantenimiento') && detailsLower.includes('habitación'));
                      if (!isIncident) return false;
                      
                      if (incidentHotelFilter !== 'todos') {
                        const roomMatch = rooms.find(r => 
                          log.detalles.includes(`N° ${r.numero}`) || 
                          log.detalles.includes(`N°${r.numero}`) || 
                          log.detalles.toLowerCase().includes(`habitación ${r.numero}`)
                        );
                        const selectedHotel = hotels.find(h => h.id === incidentHotelFilter);
                        const selectedHotelNameLower = selectedHotel ? selectedHotel.nombre.toLowerCase() : '';
                        const matchesHotel = (roomMatch && roomMatch.hotelId === incidentHotelFilter) ||
                                             (selectedHotelNameLower && detailsLower.includes(selectedHotelNameLower)) ||
                                             detailsLower.includes(incidentHotelFilter.toLowerCase());
                        if (!matchesHotel) return false;
                      }
                      return true;
                    }).length}
                  </span>
                </div>

                <div className="space-y-3 overflow-y-auto max-h-[550px] pr-1">
                  {(() => {
                    const incidentsList = allowedLogs.filter(log => {
                      const detailsLower = (log.detalles || '').toLowerCase();
                      const actionLower = (log.action || '').toLowerCase();
                      const isIncident = (
                        actionLower.includes('incidencia') || 
                        detailsLower.includes('incidencia') || 
                        (detailsLower.includes('mantenimiento') && detailsLower.includes('habitación'))
                      );
                      if (!isIncident) return false;
                      
                      if (incidentHotelFilter !== 'todos') {
                        const roomMatch = rooms.find(r => 
                          log.detalles.includes(`N° ${r.numero}`) || 
                          log.detalles.includes(`N°${r.numero}`) || 
                          log.detalles.toLowerCase().includes(`habitación ${r.numero}`)
                        );
                        const selectedHotel = hotels.find(h => h.id === incidentHotelFilter);
                        const selectedHotelNameLower = selectedHotel ? selectedHotel.nombre.toLowerCase() : '';
                        const matchesHotel = (roomMatch && roomMatch.hotelId === incidentHotelFilter) ||
                                             (selectedHotelNameLower && detailsLower.includes(selectedHotelNameLower)) ||
                                             detailsLower.includes(incidentHotelFilter.toLowerCase());
                        if (!matchesHotel) return false;
                      }
                      return true;
                    });

                    if (incidentsList.length === 0) {
                      return (
                        <div className="text-center py-20 bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                          <Wrench className="w-8 h-8 text-neutral-300 mx-auto mb-2.5" />
                          <p className="text-neutral-400 text-xs italic ">No hay registros de incidencias para las habitaciones de este establecimiento.</p>
                        </div>
                      );
                    }

                    return incidentsList.map((log, idx) => {
                      const roomMatch = rooms.find(r => 
                        log.detalles.includes(`N° ${r.numero}`) || 
                        log.detalles.includes(`N°${r.numero}`) || 
                        log.detalles.toLowerCase().includes(`habitación ${r.numero}`)
                      );

                      const formattedDate = log.timestamp 
                        ? new Date(log.timestamp).toLocaleString('es-ES', { 
                            year: 'numeric', 
                            month: 'short', 
                            day: 'numeric', 
                            hour: '2-digit', 
                            minute: '2-digit' 
                          }) 
                        : 'Fecha desconocida';

                      return (
                        <div key={log.id || idx} className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 hover:bg-neutral-100/30 transition-all space-y-2.5">
                          <div className="flex justify-between items-start gap-4">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {roomMatch ? (
                                  <span className="bg-brand-navy1 text-white text-micro font-mono font-bold px-2 py-0.5 rounded-lg">
                                    Hab N° {roomMatch.numero} ({roomMatch.estado.toUpperCase()})
                                  </span>
                                ) : (
                                  <span className="bg-neutral-800 text-white text-micro font-mono font-bold px-2 py-0.5 rounded-lg">
                                    Habitación Operativa
                                  </span>
                                )}
                                <span className="text-micro text-neutral-400 font-mono">{formattedDate}</span>
                              </div>
                              <div className="text-micro text-neutral-400 ">
                                Registrado por: <strong className="text-neutral-600 font-bold">{log.usuario}</strong> ({log.userRol ? log.userRol.replace('_', ' ').toUpperCase() : 'STAFF'})
                              </div>
                            </div>
                            
                            {roomMatch && (
                              <div className="text-right">
                                {roomMatch.estado === 'mantenimiento' ? (
                                  <div className="flex flex-col items-end gap-1.5">
                                    <span className="bg-danger-50 text-danger-700 border border-danger-100 text-micro font-bold px-1.5 py-0.5 rounded-full">
                                      Mantenimiento Activo
                                    </span>
                                    {onUpdateRoomStatus && (
                                      <Button
                                        type="button"
                                        onClick={() => {
                                          if (confirm(`¿Resolver la incidencia de la habitación N° ${roomMatch.numero} y habilitarla de nuevo para reservas?`)) {
                                            onUpdateRoomStatus(roomMatch.id, 'disponible', activeUser.nombre, activeUser.rol, "Incidencia solucionada por administración y devuelta a servicio.");
                                            notify.success(`Habitación N° ${roomMatch.numero} puesta como Disponible.`);
                                          }
                                        }}
                                        variant="success" size="sm" className="whitespace-nowrap"
                                      >
                                        Marcar Solucionada
                                      </Button>
                                    )}
                                  </div>
                                ) : (
                                  <span className="bg-success-50 text-success-700 border border-success-100 text-micro font-bold px-1.5 py-0.5 rounded-full">
                                    Solucionada / Disponible
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <p className="text-xs text-neutral-700 font-medium leading-relaxed bg-white p-2.5 rounded-xl border border-neutral-100">
                            {log.detalles}
                          </p>

                          <div className="flex justify-between items-center text-micro text-neutral-400 border-t border-neutral-200/60 pt-2 ">
                            <span>Acción Operativa: <strong className="text-neutral-600 font-bold">{log.action}</strong></span>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            </div>

          </div>
        </div>
      )}



      {/* PREVIEW ACTIVE PRE-FACTURA PDF MODAL */}
      {previewingRes && (
        <InvoicePDF
          reservation={previewingRes}
          hotel={hotels.find(h => h.id === previewingRes.hotelId)}
          room={rooms.find(r => r.id === previewingRes.roomId)}
          guest={users.find(u => u.id === previewingRes.guestId)}
          onClose={() => setPreviewingRes(null)}
          canBill={sriModulo === true}
        />
      )}



      {/* CRUD MODAL: ADD / EDIT HOTEL */}
      {showHotelModal && editingHotel && (
        <Modal
        open
        onClose={() => setShowHotelModal(false)}
        size="lg"
        bodyClassName="p-0"
        header={
          <div className="flex justify-between items-center gap-3 px-6 py-4">
              <h4 className="font-semibold text-neutral-800">Administrar Establecimiento / Propiedad</h4>
              <Button onClick={() => setShowHotelModal(false)} variant="icon">
                <X className="w-5 h-5" />
              </Button>
            </div>
        }
      >
          <StepIndicator steps={STEPS_HOTEL} current={hotelStepper.step} onGo={hotelStepper.goTo} />
          <form ref={hotelStepper.formRef} onSubmit={hotelStepper.wrapSubmit(handleHotelSubmit)} className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <StepPanel step={1} current={hotelStepper.step}>
              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Tipo de Establecimiento:</label>
                <SelectPicker label="Tipo de Establecimiento"
                  value="hotel"
                  disabled
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none bg-neutral-100 font-semibold cursor-not-allowed text-teal-700"
                >
                  <option value="hotel">Hotel / Hostal (Múltiples habitaciones independientes)</option>
                </SelectPicker>
              </div>

              {/* INMUEBLE & PROPIETARIO FIELDS (if Casa/Departamento) */}
              {(editingHotel.tipoEstablecimiento === 'casa' || editingHotel.tipoEstablecimiento === 'departamento') && (
                <div className="col-span-2 space-y-3 bg-teal-50/50 p-4 border border-teal-100/80 rounded-xl flex flex-col">
                  <h5 className="text-micro font-bold text-teal-800 uppercase tracking-widest flex items-center gap-1.5 border-b border-teal-100 pb-1.5">
                    <span>Especificaciones del Inmueble</span>
                  </h5>
                  
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-micro font-semibold text-neutral-500 block mb-1">Habitaciones:</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingHotel.detallesInmueble?.habitaciones || 1}
                        onChange={(e) => setEditingHotel({
                          ...editingHotel,
                          detallesInmueble: {
                            ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                            habitaciones: parseInt(e.target.value) || 1
                          }
                        })}
                        className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="text-micro font-semibold text-neutral-500 block mb-1">Baños:</label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingHotel.detallesInmueble?.banos || 1}
                        onChange={(e) => setEditingHotel({
                          ...editingHotel,
                          detallesInmueble: {
                            ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                            banos: parseInt(e.target.value) || 1
                          }
                        })}
                        className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="text-micro font-semibold text-neutral-500 block mb-1">Área (m²):</label>
                      <input
                        type="number"
                        min={1}
                        placeholder="Ej: 65"
                        value={editingHotel.detallesInmueble?.metrosCuadrados || ''}
                        onChange={(e) => setEditingHotel({
                          ...editingHotel,
                          detallesInmueble: {
                            ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                            metrosCuadrados: parseInt(e.target.value) || undefined
                          }
                        })}
                        className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div className="flex flex-col justify-center space-y-1 mt-2">
                      <label className="flex items-center gap-1.5 cursor-pointer text-micro font-medium text-neutral-600">
                        <input
                          type="checkbox"
                          checked={editingHotel.detallesInmueble?.amueblado !== false}
                          onChange={(e) => setEditingHotel({
                            ...editingHotel,
                            detallesInmueble: {
                              ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                              amueblado: e.target.checked
                            }
                          })}
                          className="rounded-lg text-teal-600 focus:ring-teal-500 w-3.5 h-3.5"
                        />
                        <span>¿Está Amoblado?</span>
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer text-micro font-medium text-neutral-600">
                        <input
                          type="checkbox"
                          checked={!!editingHotel.detallesInmueble?.tieneEstacionamiento}
                          onChange={(e) => setEditingHotel({
                            ...editingHotel,
                            detallesInmueble: {
                              ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                              tieneEstacionamiento: e.target.checked
                            }
                          })}
                          className="rounded-lg text-teal-600 focus:ring-teal-500 w-3.5 h-3.5"
                        />
                        <span>¿Tiene Estacionamiento?</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-teal-100">
                    <label className="text-micro font-bold text-neutral-500 block uppercase tracking-wider mb-1.5 ">IVA de la Propiedad / Alquiler:</label>
                    <label className="relative inline-flex items-center cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editingHotel.detallesInmueble?.adicionarIva !== false && editingHotel.adicionarIva !== false}
                        onChange={(e) => {
                          const val = e.target.checked;
                          setEditingHotel({
                            ...editingHotel,
                            adicionarIva: val,
                            detallesInmueble: {
                              ...(editingHotel.detallesInmueble || { habitaciones: 1, banos: 1, metrosCuadrados: 40, amueblado: true, tieneEstacionamiento: false }),
                              adicionarIva: val
                            }
                          });
                        }}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4.5 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2.5px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-teal-600"></div>
                      <span className="ml-2 text-xs font-semibold text-neutral-700">
                        {editingHotel.detallesInmueble?.adicionarIva !== false && editingHotel.adicionarIva !== false ? 'Sumar IVA al precio' : 'Precio ya incluye IVA'}
                      </span>
                    </label>
                  </div>

                  <h5 className="text-micro font-bold text-teal-800 uppercase tracking-widest flex items-center gap-1.5 border-b border-teal-100 pb-1.5 pt-2 mt-1">
                    <span>Datos de Contacto de Propietario</span>
                  </h5>
                  
                  <div className="space-y-2">
                    <div>
                      <label className="text-micro font-semibold text-neutral-500 block mb-1">Nombre Completo del Propietario:</label>
                      <input
                        type="text"
                        required
                        placeholder="Ej: Lic. Carlos Mendoza"
                        value={editingHotel.propietario?.nombre || ''}
                        onChange={(e) => setEditingHotel({
                          ...editingHotel,
                          propietario: {
                            ...(editingHotel.propietario || { nombre: '', telefono: '', email: '', documento: '' }),
                            nombre: e.target.value
                          }
                        })}
                        className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-micro font-semibold text-neutral-500 block mb-1">Teléfono Propietario:</label>
                        <input
                          type="text"
                          required
                          placeholder="Ej: +34 600 112 233"
                          value={editingHotel.propietario?.telefono || ''}
                          onChange={(e) => setEditingHotel({
                            ...editingHotel,
                            propietario: {
                              ...(editingHotel.propietario || { nombre: '', telefono: '', email: '', documento: '' }),
                              telefono: e.target.value
                            }
                          })}
                          className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500 font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-micro font-semibold text-neutral-500 block mb-1">Correo Electrónico:</label>
                        <input
                          type="email"
                          required
                          placeholder="propietario@host.com"
                          value={editingHotel.propietario?.email || ''}
                          onChange={(e) => setEditingHotel({
                            ...editingHotel,
                            propietario: {
                              ...(editingHotel.propietario || { nombre: '', telefono: '', email: '', documento: '' }),
                              email: e.target.value
                            }
                          })}
                          className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                        />
                      </div>
                    </div>
                     <div>
                      <label className="text-micro font-semibold text-neutral-500 block mb-1">Documento de Identidad (Cédula de Identidad, DNI o Pasaporte):</label>
                      <input
                        type="text"
                        placeholder="Ej: CI-093849120"
                        value={editingHotel.propietario?.documento || ''}
                        onChange={(e) => setEditingHotel({
                          ...editingHotel,
                          propietario: {
                            ...(editingHotel.propietario || { nombre: '', telefono: '', email: '', documento: '' }),
                            documento: e.target.value
                          }
                        })}
                        className="w-full text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Nombre Comercial de la Propiedad:</label>
                <input
                  type="text" required
                  value={editingHotel.nombre}
                  onChange={(e) => setEditingHotel({ ...editingHotel, nombre: e.target.value })}
                  placeholder="Ej: Hotel Sol y Mar / Casa de Campo"
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Descripción Pública:</label>
                <textarea
                  required
                  value={editingHotel.descripcion}
                  onChange={(e) => setEditingHotel({ ...editingHotel, descripcion: e.target.value })}
                  placeholder="Descripción moderna tipo landing page de Booking..."
                  className="w-full h-18 text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className="text-micro font-semibold text-neutral-500 block">Ubicación Geográfica en Ecuador:</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-teal-50/60 p-3 rounded-xl border border-teal-100">
                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Provincia:</label>
                    <SelectPicker label="Provincia"
                      value={editingHotel.provincia || ''}
                      onChange={(e) => {
                        const newProv = e.target.value;
                        const defaultCity = getCitiesForProvince(newProv)[0] || '';
                        const defaultParroquia = getParroquiasForCity(newProv, defaultCity)[0] || '';
                        setEditingHotel({
                          ...editingHotel,
                          provincia: newProv,
                          ciudad: defaultCity,
                          parroquia: defaultParroquia,
                          ubicacion: editingHotel.ubicacion || (newProv ? `${defaultParroquia ? defaultParroquia + ', ' : ''}${defaultCity}, ${newProv}, Ecuador` : '')
                        });
                      }}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800"
                    >
                      <option value="">-- Seleccionar Provincia --</option>
                      {getProvincesList().map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </SelectPicker>
                  </div>

                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Ciudad / Cantón:</label>
                    <SelectPicker label="Ciudad / Cantón"
                      value={editingHotel.ciudad || ''}
                      onChange={(e) => {
                        const newCity = e.target.value;
                        const defaultParroquia = getParroquiasForCity(editingHotel.provincia || '', newCity)[0] || '';
                        setEditingHotel({
                          ...editingHotel,
                          ciudad: newCity,
                          parroquia: defaultParroquia,
                          ubicacion: editingHotel.ubicacion || (editingHotel.provincia ? `${defaultParroquia ? defaultParroquia + ', ' : ''}${newCity}, ${editingHotel.provincia}, Ecuador` : '')
                        });
                      }}
                      disabled={!editingHotel.provincia}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800 disabled:bg-neutral-100 disabled:text-neutral-400"
                    >
                      <option value="">-- Seleccionar Ciudad --</option>
                      {getCitiesForProvince(editingHotel.provincia || '').map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </SelectPicker>
                  </div>

                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Parroquia:</label>
                    <SelectPicker label="Parroquia"
                      value={editingHotel.parroquia || ''}
                      onChange={(e) => {
                        const newParroquia = e.target.value;
                        setEditingHotel({
                          ...editingHotel,
                          parroquia: newParroquia
                        });
                      }}
                      disabled={!editingHotel.ciudad}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800 disabled:bg-neutral-100 disabled:text-neutral-400"
                    >
                      <option value="">-- Seleccionar Parroquia --</option>
                      {getParroquiasForCity(editingHotel.provincia || '', editingHotel.ciudad || '').map(par => (
                        <option key={par} value={par}>{par}</option>
                      ))}
                    </SelectPicker>
                  </div>
                </div>
              </div>

              <div className="col-span-2 space-y-1">
                <label className="text-micro font-semibold text-neutral-500 block">Ubicación Física (Dirección Exacta):</label>
                <input
                  type="text" required
                  value={editingHotel.ubicacion}
                  onChange={(e) => setEditingHotel({ ...editingHotel, ubicacion: e.target.value })}
                  placeholder="Ej: Av. Amazonas N24-01 y Cordero, Quito, Ecuador"
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium"
                />
              </div>

              <div className="col-span-2 space-y-1">
                <label className="text-micro font-semibold text-neutral-500 block">Google Maps URL o Código de Inserción (iframe):</label>
                <input
                  type="text"
                  value={editingHotel.googleMapsUrl || ''}
                  onChange={(e) => setEditingHotel({ ...editingHotel, googleMapsUrl: e.target.value })}
                  placeholder="Ej: https://maps.app.goo.gl/... o pega un código <iframe..."
                  className="w-full text-xs font-mono border border-neutral-200 p-2 rounded-lg focus:outline-none focus:border-teal-500"
                />
                <p className="text-micro text-neutral-400 leading-normal">
                  Puedes pegar el enlace para compartir de la ubicación o el código HTML de inserción de Google Maps.
                </p>

                <div className="border border-neutral-200 rounded-xl overflow-hidden mt-1.5 bg-neutral-50 h-44 relative shadow-sm">
                  {(() => {
                    const embedSrc = getMapEmbedUrl(editingHotel.ubicacion, editingHotel.googleMapsUrl);
                    if (!embedSrc) {
                      return (
                        <div className="flex flex-col items-center justify-center p-4 h-full text-center">
                          <MapPin className="w-7 h-7 text-neutral-300 mb-1" />
                          <p className="text-micro text-neutral-400 font-medium ">Escribe una dirección o enlace de Google Maps para previsualizar el mapa</p>
                        </div>
                      );
                    }

                    return (
                      <iframe
                        title="Vista de Mapa"
                        width="100%"
                        height="100%"
                        style={{ border: 0 }}
                        src={embedSrc}
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    );
                  })()}
                </div>
              </div>
              </StepPanel>

              <StepPanel step={2} current={hotelStepper.step}>
              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Teléfono:</label>
                <input
                  type="text" required
                  value={editingHotel.contacto.telefono}
                  onChange={(e) => setEditingHotel({
                    ...editingHotel,
                    contacto: { ...editingHotel.contacto, telefono: e.target.value }
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Correo Electrónico:</label>
                <input
                  type="email" required
                  value={editingHotel.contacto.email}
                  onChange={(e) => setEditingHotel({
                    ...editingHotel,
                    contacto: { ...editingHotel.contacto, email: e.target.value }
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Check-In hora:</label>
                <input
                  type="text" defaultValue={editingHotel.horarios.checkIn}
                  onChange={(e) => setEditingHotel({
                    ...editingHotel,
                    horarios: { ...editingHotel.horarios, checkIn: e.target.value }
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Check-Out hora:</label>
                <input
                  type="text" defaultValue={editingHotel.horarios.checkOut}
                  onChange={(e) => setEditingHotel({
                    ...editingHotel,
                    horarios: { ...editingHotel.horarios, checkOut: e.target.value }
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Estado de Operación:</label>
                <SelectPicker label="Estado de Operación"
                  value={editingHotel.estado}
                  onChange={(e) => setEditingHotel({ ...editingHotel, estado: e.target.value as 'activo' | 'inactivo' })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none bg-white cursor-pointer"
                >
                  <option value="activo">Activo / Disponible para Reserva</option>
                  <option value="inactivo">Inactivo (Ocultar temporalmente)</option>
                </SelectPicker>
              </div>

              {/* 15 COMPREHENSIVE HOTEL IMAGES SELECTOR SECTION */}
              <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 ">
                <div className="flex justify-between items-center pb-2 border-b border-neutral-200">
                  <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide">Imágenes y Videos del Hotel ({(editingHotel.imagenes || []).length}/15)</span>
                  <span className="text-micro text-neutral-400 font-medium">Hasta 15 fotos o videos (mediante enlace o archivo local)</span>
                </div>
                
                {/* Grid of 15 slot containers */}
                <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-8 gap-2">
                  {Array.from({ length: 15 }).map((_, idx) => {
                    const imgUrl = (editingHotel.imagenes || [])[idx];
                    const isVid = imgUrl ? (
                      imgUrl.toLowerCase().endsWith('.mp4') ||
                      imgUrl.toLowerCase().endsWith('.webm') ||
                      imgUrl.toLowerCase().endsWith('.mov') ||
                      imgUrl.includes('youtube.com') ||
                      imgUrl.includes('youtu.be') ||
                      imgUrl.includes('vimeo.com') ||
                      imgUrl.startsWith('data:video/')
                    ) : false;

                    return (
                      <div key={idx} className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200 bg-neutral-200 flex items-center justify-center group overflow-hidden shadow-sm">
                        {imgUrl ? (
                          <>
                            {isVid ? (
                              <div className="w-full h-full bg-neutral-900 flex flex-col items-center justify-center text-white relative">
                                <span className="text-lg">🎥</span>
                                <span className="text-micro uppercase font-bold tracking-tight text-white/80">Video {idx + 1}</span>
                              </div>
                            ) : (
                              <img src={imgUrl} alt={`Hotel Foto ${idx + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" onError={onImageError} />
                            )}
                            <div className="absolute top-1 left-1 bg-neutral-900/85 text-white font-mono text-micro px-1 rounded-lg">
                              {idx + 1}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextImgs = [...(editingHotel.imagenes || [])];
                                nextImgs.splice(idx, 1);
                                setEditingHotel({ ...editingHotel, imagenes: nextImgs });
                              }}
                              className="absolute inset-0 bg-danger-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-micro font-bold"
                            >
                              Quitar
                            </button>
                          </>
                        ) : (
                          <div className="text-neutral-400 text-micro font-medium p-1 text-center leading-tight">
                            Vacío<br/>
                            <span className="text-neutral-400 text-micro font-mono font-bold">#{idx + 1}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Input link field if we have fewer than 15 images */}
                {(!editingHotel.imagenes || editingHotel.imagenes.length < 15) && (
                  <div className="space-y-2 pt-1 ">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        id="new-hotel-image-input"
                        placeholder="Pega enlace de foto o video del hotel (YouTube, Vimeo, mp4)..."
                        className="flex-1 text-micro border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const input = e.currentTarget;
                            const val = input.value.trim();
                            if (val) {
                              addImageLink('hotel', val).then(ok => { if (ok) input.value = ''; });
                            }
                          }
                        }}
                      />
                      <Button
                        type="button"
                        onClick={() => {
                          const input = document.getElementById('new-hotel-image-input') as HTMLInputElement;
                          const val = input?.value?.trim();
                          if (val) {
                            addImageLink('hotel', val).then(ok => { if (ok && input) input.value = ''; });
                          }
                        }}
                        variant="primary" size="md"
                      >
                        {imageBusy ? 'Copiando…' : 'Agregar Link'}
                      </Button>
                    </div>

                    {/* Direct file upload from internal storage */}
                    <div className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-dashed border-neutral-300">
                      <span className="text-micro font-bold text-neutral-500">¿Subir foto desde el dispositivo? Se guarda en Roomia</span>
                      <label className="flex items-center gap-1 py-1 px-2.5 bg-neutral-900 text-white hover:bg-teal-600 rounded-lg text-micro font-bold cursor-pointer transition-all shadow-sm">
                        <Upload className="w-3 h-3" />
                        <span>{imageBusy ? 'Subiendo…' : 'Elegir Archivo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={!!imageBusy}
                          className="hidden"
                          onChange={(e) => handleImageUpload(e, 'hotel')}
                        />
                      </label>
                    </div>

                    {/* Suggestions list of pre-curated gorgeous unsplash hotel facades/pools */}
                    <div className="space-y-1.5 animate-fade-in">
                      <p className="text-micro text-neutral-400 font-bold block">Sugerencias estéticas de fachadas e instalaciones:</p>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: 'Fachada Moderna', url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=800' },
                          { label: 'Alberca Elegante', url: 'https://images.unsplash.com/photo-1571896349842-33c89424de2d?w=800' },
                          { label: 'Lobby de Lujo', url: 'https://images.unsplash.com/photo-1566665797739-1674de7a421a?w=800' },
                          { label: 'Spa de Ensueño', url: 'https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=800' },
                          { label: 'Video de Piscina', url: 'https://assets.mixkit.co/videos/preview/mixkit-swimming-pool-in-a-resort-40439-large.mp4' }
                        ].map((suggest, sIdx) => {
                          const alreadyHas = (editingHotel.imagenes || []).includes(suggest.url);
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              disabled={alreadyHas}
                              onClick={() => {
                                addImageLink('hotel', suggest.url);
                              }}
                              className={`px-2 py-1 rounded-lg text-micro font-semibold border transition-all cursor-pointer ${
                                alreadyHas
                                  ? 'bg-neutral-100 text-neutral-300 border-neutral-200 cursor-not-allowed'
                                  : 'bg-white text-neutral-600 border-neutral-200 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                              }`}
                            >
                              + {suggest.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Photo Brand Logo selector option to select one of the 15 images */}
                    {editingHotel.imagenes && editingHotel.imagenes.length > 0 && (
                      <div className="pt-2 border-t border-neutral-200/80 ">
                        <label className="text-micro font-bold text-neutral-500 uppercase tracking-wide block mb-1">
                          Foto Logo de Marca & Portada (Selecciona una de las fotos):
                        </label>
                        <div className="flex gap-2 overflow-x-auto py-1">
                          {editingHotel.imagenes.map((img, idx) => {
                            const isLogo = editingHotel.logo === img;
                            const isThisVid = img.toLowerCase().endsWith('.mp4') || img.toLowerCase().endsWith('.webm') || img.includes('youtube.com') || img.includes('youtu.be') || img.includes('vimeo.com');
                            if (isThisVid) return null; // Can't be a logo/cover static brand image

                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setEditingHotel({ ...editingHotel, logo: img, portada: img })}
                                className={`relative shrink-0 w-16 aspect-video rounded-lg border-2 overflow-hidden transition-all duration-200 cursor-pointer ${
                                  isLogo 
                                    ? 'border-teal-600 ring-2 ring-teal-600/10' 
                                    : 'border-neutral-300 opacity-65 hover:opacity-100 hover:border-neutral-400'
                                }`}
                                title="Establecer como Logo de Marca y Portada"
                              >
                                <img src={img} alt={`Opción ${idx + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" onError={onImageError} />
                                {isLogo && (
                                  <div className="absolute inset-0 bg-teal-600/15 flex items-center justify-center">
                                    <span className="text-micro bg-teal-600 text-white font-bold p-0.5 px-1 rounded-lg shadow-sm">LOGO</span>
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-micro text-neutral-400 mt-1 leading-normal">
                          La foto seleccionada se utilizará como logo comercial y portada principal para los clientes.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
              </StepPanel>
            </div>

            <StepPanel step={3} current={hotelStepper.step}>
            {/* COMPREHENSIVE GENERAL FREE SERVICES SECTION */}
            <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2 text-xs">
              <div className="flex justify-between items-center pb-2 border-b border-neutral-200">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-success-600" /> Servicios Generales Incluidos (Gratis)
                </span>
                <span className="text-micro text-neutral-400 font-medium">Servicios estándar incluidos en cualquier estadía</span>
              </div>

              {/* Add Service Bar */}
              <div className="space-y-2">
                <div className="flex gap-2 items-center">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPickerGeneral(!showEmojiPickerGeneral)}
                      className="w-10 h-8 text-center text-sm border border-neutral-200 rounded-lg bg-white hover:bg-neutral-50 flex items-center justify-center cursor-pointer transition-colors"
                      title="Seleccionar Emoji"
                    >
                      <span className="text-base">{generalServiceEmoji}</span>
                    </button>
                    {showEmojiPickerGeneral && (
                      <div className="absolute z-50 left-0 top-9 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                        <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                          <span className="text-micro font-bold text-neutral-600 ">Elegir Emoji</span>
                          <Button
                            onClick={() => setShowEmojiPickerGeneral(false)}
                            variant="icon" className="p-1"
                            aria-label="Cerrar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                        <EmojiPicker
                          onEmojiClick={(emojiData) => {
                            setGeneralServiceEmoji(emojiData.emoji);
                            setShowEmojiPickerGeneral(false);
                          }}
                          width={280}
                          height={320}
                          previewConfig={{ showPreview: false }}
                          skinTonesDisabled
                        />
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    placeholder="Ej:- Internet Wi-Fi de alta velocidad, Desayuno Buffet, Parqueadero"
                    value={newGeneralServiceText}
                    onChange={(e) => setNewGeneralServiceText(e.target.value)}
                    className="flex-1 text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500 h-8"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newGeneralServiceText.trim()) {
                          const fullText = `${generalServiceEmoji} ${newGeneralServiceText.trim()}`;
                          const current = editingHotel.servicios || [];
                          if (!current.includes(fullText)) {
                            setEditingHotel({
                              ...editingHotel,
                              servicios: [...current, fullText]
                            });
                          }
                          setNewGeneralServiceText('');
                        }
                      }
                    }}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => {
                      if (newGeneralServiceText.trim()) {
                        const fullText = `${generalServiceEmoji} ${newGeneralServiceText.trim()}`;
                        const current = editingHotel.servicios || [];
                        if (!current.includes(fullText)) {
                          setEditingHotel({
                            ...editingHotel,
                            servicios: [...current, fullText]
                          });
                        }
                        setNewGeneralServiceText('');
                      }
                    }}
                    variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                  >
                    Agregar
                  </Button>
                </div>
              </div>

              {/* Existing general services */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(!editingHotel.servicios || editingHotel.servicios.length === 0) ? (
                  <span className="text-micro text-neutral-400 italic">No hay servicios generales definidos. Todos los huéspedes tendrán servicios vacíos.</span>
                ) : (
                  editingHotel.servicios.map((service, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 bg-white border border-neutral-200 text-neutral-700 font-semibold px-2 py-1 rounded-lg text-micro shadow-xs"
                    >
                      {service}
                      <button
                        type="button"
                        onClick={() => {
                          const filtered = editingHotel.servicios?.filter((_, idx) => idx !== index) || [];
                          setEditingHotel({
                            ...editingHotel,
                            servicios: filtered
                          });
                        }}
                        className="hover:text-danger-500 text-neutral-400 font-bold ml-0.5 text-micro cursor-pointer"
                        title="Eliminar este servicio"
                      >
                        ✕
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* DETAILED SERVICES SECTION */}
            <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2">
              <div className="flex justify-between items-center pb-2 border-b border-neutral-200">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                  Servicios Exclusivos del Hotel
                </span>
                <span className="text-micro text-neutral-400 font-medium">Precios por persona, editables al reservar</span>
              </div>

              {/* Existing services list */}
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {(!editingHotel.serviciosDetallados || editingHotel.serviciosDetallados.length === 0) ? (
                  <p className="text-micro text-neutral-400 text-center py-2 italic dark:text-neutral-500">No hay servicios específicos creados aún para este hotel.</p>
                ) : (
                  editingHotel.serviciosDetallados.map((service, sIndex) => (
                    <div key={service.id || sIndex} className="p-2.5 rounded-lg bg-white border border-neutral-200 flex justify-between items-start gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-micro font-bold text-neutral-800 flex items-center gap-1">
                            {service.emoji && <span className="text-sm shrink-0">{service.emoji}</span>}
                            <span>{service.nombre}</span>
                          </span>
                          <span className={`text-micro font-bold px-1.5 py-0.5 rounded-lg uppercase ${
                            service.estado === 'activo' ? 'bg-success-50 text-success-700 border border-success-200/50' : 'bg-neutral-100 text-neutral-500'
                          }`}>
                            {service.estado}
                          </span>
                          <span className="text-micro font-bold px-1.5 py-0.5 rounded-lg uppercase bg-teal-50 text-teal-700 border border-teal-200/50">
                            {service.tipoCobro === 'por_dia' ? 'Por día' : 'Por estadía'}
                          </span>
                        </div>
                        <p className="text-micro text-neutral-500 mt-0.5 leading-snug line-clamp-2">{service.descripcion}</p>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                        <span className="text-xs font-extrabold text-neutral-800 font-mono">${service.precio} <span className="text-micro text-neutral-400 font-normal">/ pers {service.tipoCobro === 'por_dia' ? '/ día' : '/ estadía'}</span></span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setNewServiceForm({
                                id: service.id,
                                nombre: service.nombre,
                                precio: service.precio,
                                descripcion: service.descripcion,
                                estado: service.estado,
                                emoji: service.emoji || '',
                                tipoCobro: service.tipoCobro || 'por_estadia'
                              });
                            }}
                            className="text-micro font-bold text-teal-600 hover:text-teal-700 cursor-pointer"
                          >
                            Editar
                          </button>
                          <Button
                            type="button"
                            onClick={() => {
                              const remains = (editingHotel.serviciosDetallados || []).filter((_, i) => i !== sIndex);
                              setEditingHotel({ ...editingHotel, serviciosDetallados: remains });
                            }}
                            variant="ghost" size="sm" className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                          >
                            Quitar
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Add / Edit service sub-form */}
              <div className="p-3 bg-white border border-neutral-200 rounded-xl space-y-2.5">
                <p className="text-micro font-bold text-neutral-700 flex items-center gap-1.5 align-middle">
                  {newServiceForm.id ? "Editar Servicio" : "Agregar Nuevo Servicio"}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2 flex items-center gap-2">
                    <div className="w-16 shrink-0 relative">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Emoji</label>
                      <Button
                        type="button"
                        onClick={() => setShowEmojiPickerHotel(!showEmojiPickerHotel)}
                        variant="icon" className="w-full h-8"
                      >
                        <span className="text-base">{newServiceForm.emoji || '✨'}</span>
                        <span className="text-micro text-neutral-400 font-bold">▼</span>
                      </Button>
                      {showEmojiPickerHotel && (
                        <div className="absolute z-50 left-0 top-11 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                          <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                            <span className="text-micro font-bold text-neutral-600">Elegir Emoji</span>
                            <Button
                              onClick={() => setShowEmojiPickerHotel(false)}
                              variant="icon" className="p-1"
                              aria-label="Cerrar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                          <EmojiPicker
                            onEmojiClick={(emojiData) => {
                              setNewServiceForm(prev => ({ ...prev, emoji: emojiData.emoji }));
                              setShowEmojiPickerHotel(false);
                            }}
                            width={280}
                            height={320}
                            previewConfig={{ showPreview: false }}
                            skinTonesDisabled
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Nombre del Servicio</label>
                      <input
                        type="text"
                        placeholder="Nombre. Ej: Desayuno Premium"
                        value={newServiceForm.nombre}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, nombre: e.target.value })}
                        className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Precio Unitario ($)</label>
                    <input
                      type="number"
                      min="1"
                      placeholder="Precio ($)"
                      value={newServiceForm.precio || ''}
                      onChange={(e) => setNewServiceForm({ ...newServiceForm, precio: parseFloat(e.target.value) || 0 })}
                      className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Estado</label>
                    <SelectPicker label="Estado"
                      value={newServiceForm.estado}
                      onChange={(e) => setNewServiceForm({ ...newServiceForm, estado: e.target.value as 'activo' | 'inactivo' })}
                      className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none bg-white cursor-pointer"
                    >
                      <option value="activo">Activo</option>
                      <option value="inactivo">Inactivo</option>
                    </SelectPicker>
                  </div>

                  <div className="col-span-2">
                    <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Frecuencia / Modalidad de Cobro</label>
                    <SelectPicker label="Frecuencia / Modalidad de Cobro"
                      value={newServiceForm.tipoCobro || 'por_estadia'}
                      onChange={(e) => setNewServiceForm({ ...newServiceForm, tipoCobro: e.target.value as 'por_estadia' | 'por_dia' })}
                      className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none bg-white cursor-pointer"
                    >
                      <option value="por_estadia">Una sola vez por la estadía (Tarifa plana por persona)</option>
                      <option value="por_dia">Cobrar y calcular por cada día de estadía (Diario por persona)</option>
                    </SelectPicker>
                  </div>

                  <div className="col-span-2">
                    <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Descripción del Servicio</label>
                    <textarea
                      placeholder="Descripción del servicio y cobertura..."
                      value={newServiceForm.descripcion}
                      onChange={(e) => setNewServiceForm({ ...newServiceForm, descripcion: e.target.value })}
                      className="w-full h-11 text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none leading-tight"
                    />
                  </div>
                </div>
                <div className="flex gap-2 justify-end pt-1">
                  {newServiceForm.id && (
                    <Button
                      type="button"
                      onClick={() => {
                        setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo', emoji: '', tipoCobro: 'por_estadia' });
                      }}
                      variant="secondary" size="sm"
                    >
                      Limpiar
                    </Button>
                  )}
                  <Button
                    type="button"
                    onClick={() => {
                      if (!newServiceForm.nombre.trim()) {
                        notify.warning("Ingresa el nombre del servicio.");
                        return;
                      }
                      if (newServiceForm.precio <= 0) {
                        notify.warning("Ingresa un precio mayor a $0.");
                        return;
                      }

                      const currentList = editingHotel.serviciosDetallados || [];
                      let nextList;
                      if (newServiceForm.id) {
                        // Edit mode
                        nextList = currentList.map(s => s.id === newServiceForm.id ? { ...newServiceForm } : s);
                      } else {
                        // Add mode
                        const newServiceObj = {
                          id: `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                          nombre: newServiceForm.nombre.trim(),
                          precio: newServiceForm.precio,
                          descripcion: newServiceForm.descripcion.trim(),
                          estado: newServiceForm.estado as 'activo' | 'inactivo',
                          emoji: newServiceForm.emoji.trim() || '✨',
                          tipoCobro: newServiceForm.tipoCobro || 'por_estadia'
                        };
                        nextList = [...currentList, newServiceObj];
                      }

                      setEditingHotel({ ...editingHotel, serviciosDetallados: nextList });
                      setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo', emoji: '', tipoCobro: 'por_estadia' });
                    }}
                    variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                  >
                    {newServiceForm.id ? "Actualizar" : "Agregar"}
                  </Button>
                </div>
              </div>
            </div>

            {/* POLÍTICAS INTERNAS DE ESTADÍA */}
            <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2 ">
              <div className="flex flex-col">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                  Políticas Internas del Establecimiento ({(editingHotel.politicas || []).length})
                </span>
                <span className="text-micro text-neutral-400 font-medium">Políticas, normas de convivencia u horarios del establecimiento</span>
              </div>

              <div className="space-y-2">
                <div className="flex gap-2 items-center">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPickerPolicy(!showEmojiPickerPolicy)}
                      className="w-10 h-8 text-center text-sm border border-neutral-200 rounded-lg bg-white hover:bg-neutral-50 flex items-center justify-center cursor-pointer transition-colors"
                      title="Seleccionar Emoji"
                    >
                      <span className="text-base">{hotelPolicyEmoji}</span>
                    </button>
                    {showEmojiPickerPolicy && (
                      <div className="absolute z-50 left-0 top-9 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                        <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                          <span className="text-micro font-bold text-neutral-600 ">Elegir Emoji</span>
                          <Button
                            onClick={() => setShowEmojiPickerPolicy(false)}
                            variant="icon" className="p-1"
                            aria-label="Cerrar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                        <EmojiPicker
                          onEmojiClick={(emojiData) => {
                            setHotelPolicyEmoji(emojiData.emoji);
                            setShowEmojiPickerPolicy(false);
                          }}
                          width={280}
                          height={320}
                          previewConfig={{ showPreview: false }}
                          skinTonesDisabled
                        />
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    placeholder="Ej: Prohibido fumar en interiores, Hora de silencio 22:00, Se aceptan mascotas pequeñas"
                    value={newHotelPolicyText}
                    onChange={(e) => setNewHotelPolicyText(e.target.value)}
                    className="flex-1 text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500 h-8"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newHotelPolicyText.trim()) {
                          const fullText = `${hotelPolicyEmoji} ${newHotelPolicyText.trim()}`;
                          const current = editingHotel.politicas || [];
                          if (!current.includes(fullText)) {
                            setEditingHotel({
                              ...editingHotel,
                              politicas: [...current, fullText]
                            });
                          }
                          setNewHotelPolicyText('');
                        }
                      }
                    }}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => {
                      if (newHotelPolicyText.trim()) {
                        const fullText = `${hotelPolicyEmoji} ${newHotelPolicyText.trim()}`;
                        const current = editingHotel.politicas || [];
                        if (!current.includes(fullText)) {
                          setEditingHotel({
                            ...editingHotel,
                            politicas: [...current, fullText]
                          });
                        }
                        setNewHotelPolicyText('');
                      }
                    }}
                    variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                  >
                    Agregar
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mt-2">
                {(!editingHotel.politicas || editingHotel.politicas.length === 0) ? (
                  <span className="text-micro text-neutral-400 italic">No hay políticas internas registradas.</span>
                ) : (
                  editingHotel.politicas.map((pol, index) => (
                    <div
                      key={index}
                      className="flex justify-between items-center bg-white border border-neutral-200 text-neutral-700 font-semibold px-2.5 py-1.5 rounded-lg text-micro"
                    >
                      <span className="truncate">{pol}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const filtered = editingHotel.politicas?.filter((_, idx) => idx !== index) || [];
                          setEditingHotel({
                            ...editingHotel,
                            politicas: filtered
                          });
                        }}
                        className="text-danger-500 hover:text-danger-700 font-bold ml-2 text-micro cursor-pointer shrink-0"
                        title="Eliminar política"
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
            </StepPanel>

            <StepActions step={hotelStepper.step} total={3} onCancel={() => setShowHotelModal(false)} onBack={hotelStepper.back} onNext={hotelStepper.next} submitLabel="Guardar Establecimiento" />
          </form>
        
      </Modal>
      )}

      {/* CRUD MODAL: ADD / EDIT PROPERTY */}
      {showPropertyModal && editingProperty && (
        <Modal
        open
        onClose={() => setShowPropertyModal(false)}
        size="lg"
        bodyClassName="p-0"
        header={
          <div className="flex justify-between items-center gap-3 px-6 py-4">
              <h4 className="font-semibold text-neutral-800">Administrar Propiedad (Casa / Departamento)</h4>
              <Button 
                type="button"
                onClick={() => setShowPropertyModal(false)} 
                variant="icon"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
        }
      >
          <StepIndicator steps={STEPS_PROP} current={propStepper.step} onGo={propStepper.goTo} />
          <form ref={propStepper.formRef} onSubmit={propStepper.wrapSubmit(handlePropertySubmit)} className="p-6 space-y-4">
            
            <StepPanel step={1} current={propStepper.step}>
            {/* FINALIDAD Y TIPO */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Tipo de Propiedad:</label>
                <SelectPicker label="Tipo de Propiedad"
                  value={editingProperty.tipoEstablecimiento || 'casa'}
                  onChange={(e) => setEditingProperty({
                    ...editingProperty,
                    tipoEstablecimiento: e.target.value as 'casa' | 'departamento'
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none bg-white font-semibold cursor-pointer text-teal-700"
                >
                  <option value="casa">Casa</option>
                  <option value="departamento">Departamento</option>
                </SelectPicker>
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Finalidad Comercial:</label>
                <SelectPicker label="Finalidad Comercial"
                  value={editingProperty.finalidad || 'alquiler'}
                  onChange={(e) => setEditingProperty({
                    ...editingProperty,
                    finalidad: e.target.value as 'alquiler' | 'venta'
                  })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none bg-white font-semibold cursor-pointer text-warning-700"
                >
                  <option value="alquiler">En Alquiler</option>
                  <option value="venta">En Venta</option>
                </SelectPicker>
              </div>
            </div>

            {/* DATOS BASICOS */}
            <div className="space-y-3">
              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Nombre Comercial de la Propiedad:</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Penthouse sobre la Av. Amazonas / Villa del Valle"
                  value={editingProperty.nombre}
                  onChange={(e) => setEditingProperty({ ...editingProperty, nombre: e.target.value })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none font-semibold text-neutral-800"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Descripción Detallada:</label>
                <textarea
                  required
                  placeholder="Describa la propiedad, distribución, comodidades y cercanía..."
                  value={editingProperty.descripcion}
                  onChange={(e) => setEditingProperty({ ...editingProperty, descripcion: e.target.value })}
                  className="w-full h-20 text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none leading-relaxed"
                />
              </div>
            </div>

            {/* DETALLES DE INMUEBLE (REQUERIDOS EN 0 AL EMPEZAR) */}
            <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-4 space-y-3">
              <h5 className="text-micro font-bold text-neutral-700 uppercase tracking-wider border-b border-neutral-200 pb-1.5 flex items-center gap-1">
                <span>Especificaciones Técnicas (Requeridos)</span>
              </h5>

              <div className="grid grid-cols-3 gap-2.5 font-mono">
                <div>
                  <label className="text-micro font-bold text-neutral-500 block mb-1 ">Habitaciones:</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={editingProperty.detallesInmueble?.habitaciones === 0 ? '' : (editingProperty.detallesInmueble?.habitaciones ?? '')}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setEditingProperty({
                        ...editingProperty,
                        detallesInmueble: {
                          ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                          habitaciones: isNaN(val) ? 0 : val
                        }
                      });
                    }}
                    className="w-full text-xs font-semibold text-center border border-neutral-200 p-1.5 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-micro font-bold text-neutral-500 block mb-1 ">Baños Completos:</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={editingProperty.detallesInmueble?.banos === 0 ? '' : (editingProperty.detallesInmueble?.banos ?? '')}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setEditingProperty({
                        ...editingProperty,
                        detallesInmueble: {
                          ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                          banos: isNaN(val) ? 0 : val
                        }
                      });
                    }}
                    className="w-full text-xs font-semibold text-center border border-neutral-200 p-1.5 rounded-lg focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-micro font-bold text-neutral-500 block mb-1 ">Superficie m²:</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="m²"
                    value={editingProperty.detallesInmueble?.metrosCuadrados || ''}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setEditingProperty({
                        ...editingProperty,
                        detallesInmueble: {
                          ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                          metrosCuadrados: isNaN(val) ? undefined : val
                        }
                      });
                    }}
                    className="w-full text-xs font-semibold text-center border border-neutral-200 p-1.5 rounded-lg focus:outline-none text-teal-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="text-micro font-bold text-neutral-500 block mb-1 ">Precio Comercial de Propiedad (USD):</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1 text-neutral-400 font-bold text-xs">$</span>
                    <input
                      type="number"
                      required
                      min="1"
                      placeholder="Ej: 450 (alquiler) / 85000 (venta)"
                      value={editingProperty.detallesInmueble?.precio || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setEditingProperty({
                          ...editingProperty,
                          detallesInmueble: {
                            ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                            precio: isNaN(val) ? 0 : val
                          }
                        });
                      }}
                      className="w-full text-xs font-semibold pl-6 pr-3 py-1.5 border border-neutral-200 rounded-lg focus:outline-none text-neutral-800 font-mono"
                    />
                  </div>
                </div>

                <div className="flex flex-col justify-end pb-1 pl-0.5">
                  <label className="text-micro font-bold text-neutral-500 block uppercase tracking-wider mb-1.5 ">IVA de la Propiedad / Alquiler:</label>
                  <label className="relative inline-flex items-center cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editingProperty.detallesInmueble?.adicionarIva !== false && editingProperty.adicionarIva !== false}
                      onChange={(e) => {
                        const val = e.target.checked;
                        setEditingProperty({
                          ...editingProperty,
                          adicionarIva: val,
                          detallesInmueble: {
                            ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                            adicionarIva: val
                          }
                        });
                      }}
                      className="sr-only peer"
                    />
                    <div className="w-8 h-4.5 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2.5px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-teal-600"></div>
                    <span className="ml-2 text-xs font-semibold text-neutral-700">
                      {editingProperty.detallesInmueble?.adicionarIva !== false && editingProperty.adicionarIva !== false ? 'Sumar IVA al precio' : 'Precio ya incluye IVA'}
                    </span>
                  </label>
                </div>
              </div>

              {(editingProperty.finalidad || 'alquiler') === 'alquiler' && (
                <div className="pt-1">
                  <label className="text-micro font-bold text-neutral-500 block mb-1 ">Tiempo mínimo de alquiler:</label>
                  <SelectPicker label="Tiempo mínimo de alquiler"
                    value={getRentalMinMonths(editingProperty)}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      detallesInmueble: {
                        ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                        minimoMesesAlquiler: parseInt(e.target.value, 10)
                      }
                    })}
                    className="w-full text-xs font-semibold border border-neutral-200 p-2 rounded-lg focus:outline-none bg-white cursor-pointer text-neutral-800"
                  >
                    {RENTAL_MIN_CHOICES.map(n => (
                      <option key={n} value={n}>Mínimo {formatRentalMonths(n)}</option>
                    ))}
                  </SelectPicker>
                  <p className="text-micro text-neutral-400 mt-1 ">
                    El cliente solo podrá contratar desde este plazo en adelante, en el portal y en el walk-in.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1.5">
                <label className="flex items-center gap-2 text-xs font-medium text-neutral-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editingProperty.detallesInmueble?.amueblado || false}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      detallesInmueble: {
                        ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                        amueblado: e.target.checked
                      }
                    })}
                    className="w-4 h-4 text-teal-600 accent-teal-600 rounded-lg cursor-pointer"
                  />
                  <span>¿Viene Amueblado?</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-medium text-neutral-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editingProperty.detallesInmueble?.tieneEstacionamiento || false}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      detallesInmueble: {
                        ...(editingProperty.detallesInmueble || { habitaciones: 0, banos: 0 }),
                        tieneEstacionamiento: e.target.checked
                      }
                    })}
                    className="w-4 h-4 text-teal-600 accent-teal-600 rounded-lg cursor-pointer"
                  />
                  <span>Tiene Cochera / Estac.</span>
                </label>
              </div>
            </div>
            </StepPanel>

            <StepPanel step={2} current={propStepper.step}>
            {/* HISTORIAL Y DETALLES DEL PROPIETARIO */}
            <div className="bg-teal-50 border border-teal-100 rounded-xl p-4 space-y-3">
              <h5 className="text-micro font-bold text-teal-800 uppercase tracking-wider border-b border-teal-200 pb-1.5 flex items-center gap-1">
                <span>Datos de Contacto del Propietario</span>
              </h5>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="text-micro font-bold text-teal-800 block mb-0.5">Nombre Completo del Propietario:</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Lic. Carlos Mendoza"
                    value={editingProperty.propietario?.nombre || ''}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      propietario: {
                        ...(editingProperty.propietario || { nombre: '', telefono: '', email: '' }),
                        nombre: e.target.value
                      }
                    })}
                    className="w-full text-xs border border-teal-200/80 p-2 rounded-lg bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-micro font-bold text-teal-800 block mb-0.5">WhatsApp / Celular:</label>
                  <input
                    type="tel"
                    required
                    placeholder="Ej: 099123456"
                    value={editingProperty.propietario?.telefono || ''}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      propietario: {
                        ...(editingProperty.propietario || { nombre: '', telefono: '', email: '' }),
                        telefono: e.target.value
                      }
                    })}
                    className="w-full text-xs border border-teal-200/80 p-2 rounded-lg bg-white focus:outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="text-micro font-bold text-teal-800 block mb-0.5">Identificación / C.I.:</label>
                  <input
                    type="text"
                    placeholder="Ej: 1712345678"
                    value={editingProperty.propietario?.documento || ''}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      propietario: {
                        ...(editingProperty.propietario || { nombre: '', telefono: '', email: '' }),
                        documento: e.target.value
                      }
                    })}
                    className="w-full text-xs border border-teal-200/80 p-2 rounded-lg bg-white focus:outline-none font-mono"
                  />
                </div>

                <div className="col-span-2 font-mono">
                  <label className="text-micro font-bold text-teal-800 block mb-0.5 ">Correo electrónico:</label>
                  <input
                    type="email"
                    required
                    placeholder="Ej: propietario@roomiasaas.com"
                    value={editingProperty.propietario?.email || ''}
                    onChange={(e) => setEditingProperty({
                      ...editingProperty,
                      propietario: {
                        ...(editingProperty.propietario || { nombre: '', telefono: '', email: '' }),
                        email: e.target.value
                      }
                    })}
                    className="w-full text-xs border border-teal-200/80 p-2 rounded-lg bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* GEOLOCALIZACION */}
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-micro font-semibold text-neutral-500 block">Ubicación Geográfica en Ecuador:</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-teal-50/60 p-3 rounded-xl border border-teal-100">
                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Provincia:</label>
                    <SelectPicker label="Provincia"
                      value={editingProperty.provincia || ''}
                      onChange={(e) => {
                        const newProv = e.target.value;
                        const defaultCity = getCitiesForProvince(newProv)[0] || '';
                        const defaultParroquia = getParroquiasForCity(newProv, defaultCity)[0] || '';
                        setEditingProperty({
                          ...editingProperty,
                          provincia: newProv,
                          ciudad: defaultCity,
                          parroquia: defaultParroquia,
                          ubicacion: editingProperty.ubicacion || (newProv ? `${defaultParroquia ? defaultParroquia + ', ' : ''}${defaultCity}, ${newProv}, Ecuador` : '')
                        });
                      }}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800"
                    >
                      <option value="">-- Seleccionar Provincia --</option>
                      {getProvincesList().map(p => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </SelectPicker>
                  </div>

                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Ciudad / Cantón:</label>
                    <SelectPicker label="Ciudad / Cantón"
                      value={editingProperty.ciudad || ''}
                      onChange={(e) => {
                        const newCity = e.target.value;
                        const defaultParroquia = getParroquiasForCity(editingProperty.provincia || '', newCity)[0] || '';
                        setEditingProperty({
                          ...editingProperty,
                          ciudad: newCity,
                          parroquia: defaultParroquia,
                          ubicacion: editingProperty.ubicacion || (editingProperty.provincia ? `${defaultParroquia ? defaultParroquia + ', ' : ''}${newCity}, ${editingProperty.provincia}, Ecuador` : '')
                        });
                      }}
                      disabled={!editingProperty.provincia}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800 disabled:bg-neutral-100 disabled:text-neutral-400"
                    >
                      <option value="">-- Seleccionar Ciudad --</option>
                      {getCitiesForProvince(editingProperty.provincia || '').map(c => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </SelectPicker>
                  </div>

                  <div>
                    <label className="text-micro font-bold text-teal-800 block mb-1">Parroquia:</label>
                    <SelectPicker label="Parroquia"
                      value={editingProperty.parroquia || ''}
                      onChange={(e) => {
                        const newParroquia = e.target.value;
                        setEditingProperty({
                          ...editingProperty,
                          parroquia: newParroquia
                        });
                      }}
                      disabled={!editingProperty.ciudad}
                      className="w-full text-xs border border-teal-200 bg-white p-2 rounded-lg focus:outline-none focus:border-teal-500 font-medium text-neutral-800 disabled:bg-neutral-100 disabled:text-neutral-400"
                    >
                      <option value="">-- Seleccionar Parroquia --</option>
                      {getParroquiasForCity(editingProperty.provincia || '', editingProperty.ciudad || '').map(par => (
                        <option key={par} value={par}>{par}</option>
                      ))}
                    </SelectPicker>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Dirección Exacta (Ubicación):</label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Calle 15 de Noviembre y Av. de los Granados, Quito, Ecuador"
                  value={editingProperty.ubicacion}
                  onChange={(e) => setEditingProperty({ ...editingProperty, ubicacion: e.target.value })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none font-semibold text-neutral-800"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Enlace de Google Maps (URL / Pin):</label>
                <input
                  type="text"
                  placeholder="Ej: https://maps.google.com/... o enlace para compartir"
                  value={editingProperty.googleMapsUrl || ''}
                  onChange={(e) => setEditingProperty({ ...editingProperty, googleMapsUrl: e.target.value })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none font-mono"
                />
                <div className="border border-neutral-200 rounded-xl overflow-hidden mt-1.5 bg-neutral-50 h-36 relative shadow-sm">
                  {(() => {
                    const embedSrc = getMapEmbedUrl(editingProperty.ubicacion, editingProperty.googleMapsUrl);
                    if (!embedSrc) {
                      return (
                        <div className="flex flex-col items-center justify-center p-3 h-full text-center">
                          <MapPin className="w-6 h-6 text-neutral-300 mb-1" />
                          <p className="text-micro text-neutral-400 font-medium ">Escribe una dirección o enlace de Google Maps para previsualizar el mapa</p>
                        </div>
                      );
                    }

                    return (
                      <iframe
                        title="Vista de Mapa de la Propiedad"
                        width="100%"
                        height="100%"
                        style={{ border: 0 }}
                        src={embedSrc}
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* 15 COMPREHENSIVE PROPERTY IMAGES SELECTOR SECTION */}
            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-xl space-y-3 ">
              <div className="flex justify-between items-center pb-2 border-b border-neutral-200">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide">Imágenes y Videos del Inmueble ({(editingProperty.imagenes || []).length}/15)</span>
                <span className="text-micro text-neutral-400 font-medium font-semibold">Hasta 15 fotos o videos (mediante enlace o archivo local)</span>
              </div>

              {/* Grid of 15 slots */}
              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-8 gap-2">
                {Array.from({ length: 15 }).map((_, idx) => {
                  const imgUrl = (editingProperty.imagenes || [])[idx];
                  const isVid = imgUrl ? (
                    imgUrl.toLowerCase().endsWith('.mp4') ||
                    imgUrl.toLowerCase().endsWith('.webm') ||
                    imgUrl.toLowerCase().endsWith('.mov') ||
                    imgUrl.includes('youtube.com') ||
                    imgUrl.includes('youtu.be') ||
                    imgUrl.includes('vimeo.com') ||
                    imgUrl.startsWith('data:video/')
                  ) : false;

                  return (
                    <div key={idx} className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200 bg-neutral-200 flex items-center justify-center group overflow-hidden shadow-sm">
                      {imgUrl ? (
                        <>
                          {isVid ? (
                            <div className="w-full h-full bg-neutral-900 flex flex-col items-center justify-center text-white relative">
                              <span className="text-sm">🎥</span>
                              <span className="text-micro uppercase font-bold tracking-tight text-white/80">Video {idx + 1}</span>
                            </div>
                          ) : (
                            <img src={imgUrl} alt={`Inmueble Foto ${idx + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" onError={onImageError} />
                          )}
                          <div className="absolute top-1 left-1 bg-neutral-900/85 text-white font-mono text-micro px-1 rounded-lg">
                            {idx + 1}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextImgs = [...(editingProperty.imagenes || [])];
                              nextImgs.splice(idx, 1);
                              setEditingProperty({ ...editingProperty, imagenes: nextImgs });
                            }}
                            className="absolute inset-0 bg-danger-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-micro font-bold"
                          >
                            Quitar
                          </button>
                        </>
                      ) : (
                        <div className="text-neutral-400 text-micro font-medium p-1 text-center leading-tight">
                          Vacío<br/>
                          <span className="text-neutral-400 text-micro font-mono">#{idx + 1}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Adding New URL link if space permits */}
              {(!editingProperty.imagenes || editingProperty.imagenes.length < 15) && (
                <div className="space-y-2 pt-1 ">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      id="new-property-image-input"
                      placeholder="Pega enlace de foto o video del inmueble (YouTube, Vimeo, mp4)..."
                      className="flex-1 text-micro border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const input = e.currentTarget;
                          const val = input.value.trim();
                          if (val) {
                            addImageLink('property', val).then(ok => { if (ok) input.value = ''; });
                          }
                        }
                      }}
                    />
                    <Button
                      type="button"
                      onClick={() => {
                        const input = document.getElementById('new-property-image-input') as HTMLInputElement;
                        const val = input?.value?.trim();
                        if (val) {
                          addImageLink('property', val).then(ok => { if (ok && input) input.value = ''; });
                        }
                      }}
                      variant="primary" size="md"
                    >
                      {imageBusy ? 'Copiando…' : 'Agregar Link'}
                    </Button>
                  </div>

                  {/* Local File upload element */}
                  <div className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-dashed border-neutral-300">
                    <span className="text-micro font-bold text-neutral-500">¿Subir foto desde el dispositivo? Se guarda en Roomia</span>
                    <label className="flex items-center gap-1 py-1 px-2.5 bg-neutral-900 text-white hover:bg-teal-600 rounded-lg text-micro font-bold cursor-pointer transition-all shadow-sm">
                      <Upload className="w-3 h-3" />
                      <span>{imageBusy ? 'Subiendo…' : 'Elegir Archivo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={!!imageBusy}
                        className="hidden"
                        onChange={(e) => handleImageUpload(e, 'property')}
                      />
                    </label>
                  </div>

                  {/* Pre-curated Suggestions list */}
                  <div className="space-y-1.5 animate-fade-in">
                    <p className="text-micro text-neutral-400 font-bold block">Sugerencias estéticas de Inmuebles:</p>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: 'Casa de Lujo', url: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?w=800' },
                        { label: 'Depto Loft', url: 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800' },
                        { label: 'Living Room', url: 'https://images.unsplash.com/photo-1484154218962-a197022b5858?w=800' },
                        { label: 'Video Demo', url: 'https://assets.mixkit.co/videos/preview/mixkit-swimming-pool-in-a-resort-40439-large.mp4' }
                      ].map((suggest, sIdx) => {
                        const alreadyHas = (editingProperty.imagenes || []).includes(suggest.url);
                        return (
                          <button
                            key={sIdx}
                            type="button"
                            disabled={alreadyHas}
                            onClick={() => {
                              addImageLink('property', suggest.url);
                            }}
                            className={`px-2 py-1 rounded-lg text-micro font-semibold border transition-all cursor-pointer ${
                              alreadyHas
                                ? 'bg-neutral-100 text-neutral-300 border-neutral-200 cursor-not-allowed'
                                : 'bg-white text-neutral-600 border-neutral-200 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                            }`}
                          >
                            + {suggest.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
            </StepPanel>

            <StepPanel step={3} current={propStepper.step}>
            {/* SERVICIOS INCLUIDOS (GRATIS) */}
            <div className="space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2 text-xs">
              <div className="flex flex-col border-b border-neutral-200 pb-1.5 mb-2">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5 ">
                  Servicios Incluidos (Gratis) ({(editingProperty.servicios || []).length})
                </span>
                <span className="text-micro text-neutral-400 font-medium ">Servicios y comodidades que ya vienen incluidos gratis en la propiedad</span>
              </div>

              <div className="space-y-2">
                <div className="flex gap-2 items-center">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPickerPropertyService(!showEmojiPickerPropertyService)}
                      className="w-10 h-8 text-center text-sm border border-neutral-200 rounded-lg bg-white hover:bg-neutral-50 flex items-center justify-center cursor-pointer transition-colors"
                      title="Seleccionar Emoji"
                    >
                      <span className="text-base">{propertyServiceEmoji}</span>
                    </button>
                    {showEmojiPickerPropertyService && (
                      <div className="absolute z-50 left-0 top-9 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                        <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                          <span className="text-micro font-bold text-neutral-600 ">Elegir Emoji</span>
                          <Button
                            onClick={() => setShowEmojiPickerPropertyService(false)}
                            variant="icon" className="p-1"
                            aria-label="Cerrar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                        <EmojiPicker
                          onEmojiClick={(emojiData) => {
                            setPropertyServiceEmoji(emojiData.emoji);
                            setShowEmojiPickerPropertyService(false);
                          }}
                          width={280}
                          height={320}
                          previewConfig={{ showPreview: false }}
                          skinTonesDisabled
                        />
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    placeholder="Ej / Wifi Fibra Óptica, Agua Caliente, Aire Acondicionado, Estacionamiento Gratis"
                    value={newPropertyServiceText}
                    onChange={(e) => setNewPropertyServiceText(e.target.value)}
                    className="flex-1 text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500 font-semibold text-neutral-800 h-8"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newPropertyServiceText.trim()) {
                          const fullText = `${propertyServiceEmoji} ${newPropertyServiceText.trim()}`;
                          const current = editingProperty.servicios || [];
                          if (!current.includes(fullText)) {
                            setEditingProperty({
                              ...editingProperty,
                              servicios: [...current, fullText]
                            });
                          }
                          setNewPropertyServiceText('');
                        }
                      }
                    }}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => {
                      if (newPropertyServiceText.trim()) {
                        const fullText = `${propertyServiceEmoji} ${newPropertyServiceText.trim()}`;
                        const current = editingProperty.servicios || [];
                        if (!current.includes(fullText)) {
                          setEditingProperty({
                            ...editingProperty,
                            servicios: [...current, fullText]
                          });
                        }
                        setNewPropertyServiceText('');
                      }
                    }}
                    variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                  >
                    Agregar
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5 mt-2 font-semibold">
                {(!editingProperty.servicios || editingProperty.servicios.length === 0) ? (
                  <span className="text-micro text-neutral-400 italic">No hay servicios incluidos definidos aún.</span>
                ) : (
                  editingProperty.servicios.map((service, index) => (
                    <span
                      key={index}
                      className="inline-flex items-center gap-1 bg-white border border-neutral-200 text-neutral-700 font-semibold px-2 py-1 rounded-lg text-micro shadow-xs"
                    >
                      {service}
                      <button
                        type="button"
                        onClick={() => {
                          const filtered = editingProperty.servicios?.filter((_, idx) => idx !== index) || [];
                          setEditingProperty({
                            ...editingProperty,
                            servicios: filtered
                          });
                        }}
                        className="text-danger-500 hover:text-danger-700 ml-1 font-bold font-mono focus:outline-none cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* POLÍTICAS INTERNAS DEL INMUEBLE */}
            <div className="space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2 text-xs">
              <div className="flex flex-col">
                <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5 ">
                  Políticas Internas de esta Propiedad ({(editingProperty.politicas || []).length})
                </span>
                <span className="text-micro text-neutral-400 font-medium ">Normas de convivencia, políticas de cuidado o requisitos del propietario</span>
              </div>

              <div className="space-y-2">
                <div className="flex gap-2 items-center">
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPickerPropertyPolicy(!showEmojiPickerPropertyPolicy)}
                      className="w-10 h-8 text-center text-sm border border-neutral-200 rounded-lg bg-white hover:bg-neutral-50 flex items-center justify-center cursor-pointer transition-colors"
                      title="Seleccionar Emoji"
                    >
                      <span className="text-base">{propertyPolicyEmoji}</span>
                    </button>
                    {showEmojiPickerPropertyPolicy && (
                      <div className="absolute z-50 left-0 top-9 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                        <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                          <span className="text-micro font-bold text-neutral-600 ">Elegir Emoji</span>
                          <Button
                            onClick={() => setShowEmojiPickerPropertyPolicy(false)}
                            variant="icon" className="p-1"
                            aria-label="Cerrar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                        <EmojiPicker
                          onEmojiClick={(emojiData) => {
                            setPropertyPolicyEmoji(emojiData.emoji);
                            setShowEmojiPickerPropertyPolicy(false);
                          }}
                          width={280}
                          height={320}
                          previewConfig={{ showPreview: false }}
                          skinTonesDisabled
                        />
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    placeholder="Ej: Cuidado obligatorio del jardín, No se permiten fiestas, Se solicita identificación"
                    value={newPropertyPolicyText}
                    onChange={(e) => setNewPropertyPolicyText(e.target.value)}
                    className="flex-1 text-xs bg-white border border-neutral-200 p-1.5 rounded-lg focus:outline-none focus:border-teal-500 h-8"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (newPropertyPolicyText.trim()) {
                          const fullText = `${propertyPolicyEmoji} ${newPropertyPolicyText.trim()}`;
                          const current = editingProperty.politicas || [];
                          if (!current.includes(fullText)) {
                            setEditingProperty({
                              ...editingProperty,
                              politicas: [...current, fullText]
                            });
                          }
                          setNewPropertyPolicyText('');
                        }
                      }
                    }}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    onClick={() => {
                      if (newPropertyPolicyText.trim()) {
                        const fullText = `${propertyPolicyEmoji} ${newPropertyPolicyText.trim()}`;
                        const current = editingProperty.politicas || [];
                        if (!current.includes(fullText)) {
                          setEditingProperty({
                            ...editingProperty,
                            politicas: [...current, fullText]
                          });
                        }
                        setNewPropertyPolicyText('');
                      }
                    }}
                    variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                  >
                    Agregar
                  </Button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 mt-2">
                {(!editingProperty.politicas || editingProperty.politicas.length === 0) ? (
                  <span className="text-micro text-neutral-400 italic ">No hay políticas registradas para esta propiedad.</span>
                ) : (
                  editingProperty.politicas.map((pol, index) => (
                    <div
                      key={index}
                      className="flex justify-between items-center bg-white border border-neutral-200 text-neutral-700 font-semibold px-2.5 py-1.5 rounded-lg text-micro "
                    >
                      <span className="truncate">{pol}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const filtered = editingProperty.politicas?.filter((_, idx) => idx !== index) || [];
                          setEditingProperty({
                            ...editingProperty,
                            politicas: filtered
                          });
                        }}
                        className="text-danger-500 hover:text-danger-700 font-bold ml-2 text-micro cursor-pointer shrink-0"
                        title="Eliminar política"
                      >
                        ✕
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* SERVICIOS DETALLADOS PARA ALQUILER */}
            {editingProperty.finalidad !== 'venta' && (
              <div className="space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200 mt-2">
                <div className="flex justify-between items-center pb-2 border-b border-neutral-200">
                  <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide flex items-center gap-1.5">
                    Servicios Adicionales en Alquiler
                  </span>
                  <span className="text-micro text-neutral-400 font-medium">Precios por persona, editables en reserva</span>
                </div>

                {/* Existing services list */}
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {(!editingProperty.serviciosDetallados || editingProperty.serviciosDetallados.length === 0) ? (
                    <p className="text-micro text-neutral-400 text-center py-2 italic dark:text-neutral-500">No hay servicios adicionales creados aún para esta propiedad.</p>
                  ) : (
                    editingProperty.serviciosDetallados.map((service, sIndex) => (
                      <div key={service.id || sIndex} className="p-2.5 rounded-lg bg-white border border-neutral-200 flex justify-between items-start gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-micro font-bold text-neutral-800 flex items-center gap-1">
                              {service.emoji && <span className="text-sm shrink-0">{service.emoji}</span>}
                              <span>{service.nombre}</span>
                            </span>
                            <span className={`text-micro font-bold px-1.5 py-0.5 rounded-lg uppercase ${
                              service.estado === 'activo' ? 'bg-success-50 text-success-700 border border-success-200/50' : 'bg-neutral-100 text-neutral-500'
                            }`}>
                              {service.estado}
                            </span>
                            <span className="text-micro font-bold px-1.5 py-0.5 rounded-lg uppercase bg-teal-50 text-teal-700 border border-teal-200/50">
                              {service.tipoCobro === 'por_dia' ? 'Por día' : 'Por estadía'}
                            </span>
                          </div>
                          <p className="text-micro text-neutral-500 mt-0.5 leading-snug line-clamp-2">{service.descripcion}</p>
                        </div>
                        <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                          <span className="text-xs font-extrabold text-neutral-800 font-mono">${service.precio} <span className="text-micro text-neutral-400 font-normal">/ pers {service.tipoCobro === 'por_dia' ? '/ día' : '/ estadía'}</span></span>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setNewServiceForm({
                                  id: service.id,
                                  nombre: service.nombre,
                                  precio: service.precio,
                                  descripcion: service.descripcion,
                                  estado: service.estado,
                                  emoji: service.emoji || '',
                                  tipoCobro: service.tipoCobro || 'por_estadia'
                                });
                              }}
                              className="text-micro font-bold text-teal-600 hover:text-teal-700 cursor-pointer"
                            >
                              Editar
                            </button>
                            <Button
                              type="button"
                              onClick={() => {
                                const remains = (editingProperty.serviciosDetallados || []).filter((_, i) => i !== sIndex);
                                setEditingProperty({ ...editingProperty, serviciosDetallados: remains });
                              }}
                              variant="ghost" size="sm" className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                            >
                              Quitar
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Add / Edit service sub-form */}
                <div className="p-3 bg-white border border-neutral-200 rounded-xl space-y-2.5">
                  <p className="text-micro font-bold text-neutral-700 flex items-center gap-1.5 align-middle ">
                    {newServiceForm.id ? "Editar Servicio Adicional" : "Agregar Servicio Adicional"}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                  <div className="col-span-2 flex items-center gap-2">
                    <div className="w-16 shrink-0 relative">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Emoji</label>
                      <Button
                        type="button"
                        onClick={() => setShowEmojiPickerProperty(!showEmojiPickerProperty)}
                        variant="icon" className="w-full h-8"
                      >
                        <span className="text-base">{newServiceForm.emoji || '✨'}</span>
                        <span className="text-micro text-neutral-400 font-bold">▼</span>
                      </Button>
                      {showEmojiPickerProperty && (
                        <div className="absolute z-50 left-0 top-11 bg-white rounded-xl shadow-xl border border-neutral-200 p-1 w-[290px]">
                          <div className="flex justify-between items-center mb-1 px-2 py-1 bg-neutral-50 rounded-t-lg">
                            <span className="text-micro font-bold text-neutral-600">Elegir Emoji</span>
                            <Button
                              onClick={() => setShowEmojiPickerProperty(false)}
                              variant="icon" className="p-1"
                              aria-label="Cerrar"
                            >
                              <X className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                          <EmojiPicker
                            onEmojiClick={(emojiData) => {
                              setNewServiceForm(prev => ({ ...prev, emoji: emojiData.emoji }));
                              setShowEmojiPickerProperty(false);
                            }}
                            width={280}
                            height={320}
                            previewConfig={{ showPreview: false }}
                            skinTonesDisabled
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Nombre del Servicio</label>
                      <input
                        type="text"
                        placeholder="Nombre. Ej: Desayuno americano, Transfer al aeropuerto"
                        value={newServiceForm.nombre}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, nombre: e.target.value })}
                        className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none"
                      />
                    </div>
                  </div>

                    <div>
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Precio Unitario ($)</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="Precio ($)"
                        value={newServiceForm.precio || ''}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, precio: parseFloat(e.target.value) || 0 })}
                        className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Estado</label>
                      <SelectPicker label="Estado"
                        value={newServiceForm.estado}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, estado: e.target.value as 'activo' | 'inactivo' })}
                        className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none bg-white cursor-pointer"
                      >
                        <option value="activo">Activo</option>
                        <option value="inactivo">Inactivo</option>
                      </SelectPicker>
                    </div>

                    <div className="col-span-2">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Frecuencia / Modalidad de Cobro</label>
                      <SelectPicker label="Frecuencia / Modalidad de Cobro"
                        value={newServiceForm.tipoCobro || 'por_estadia'}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, tipoCobro: e.target.value as 'por_estadia' | 'por_dia' })}
                        className="w-full text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none bg-white cursor-pointer"
                      >
                        <option value="por_estadia">Una sola vez por la estadía (Tarifa plana por persona)</option>
                        <option value="por_dia">Cobrar y calcular por cada día de estadía (Diario por persona)</option>
                      </SelectPicker>
                    </div>

                    <div className="col-span-2">
                      <label className="text-micro text-neutral-400 block mb-0.5 font-bold uppercase">Descripción del Servicio</label>
                      <textarea
                        placeholder="Descripción del servicio..."
                        value={newServiceForm.descripcion}
                        onChange={(e) => setNewServiceForm({ ...newServiceForm, descripcion: e.target.value })}
                        className="w-full h-11 text-xs border border-neutral-200 p-1.5 rounded-lg focus:outline-none leading-tight"
                      />
                    </div>
                  </div>
                  <div className="flex gap-2 justify-end pt-1">
                    {newServiceForm.id && (
                      <Button
                        type="button"
                        onClick={() => {
                          setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo', emoji: '', tipoCobro: 'por_estadia' });
                        }}
                        variant="secondary" size="sm"
                      >
                        Limpiar
                      </Button>
                    )}
                    <Button
                      type="button"
                      onClick={() => {
                        if (!newServiceForm.nombre.trim()) {
                          notify.warning("Ingresa el nombre del servicio.");
                          return;
                        }
                        if (newServiceForm.precio <= 0) {
                          notify.warning("Ingresa un precio mayor a $0.");
                          return;
                        }

                        const currentList = editingProperty.serviciosDetallados || [];
                        let nextList;
                        if (newServiceForm.id) {
                          // Edit mode
                          nextList = currentList.map(s => s.id === newServiceForm.id ? { ...newServiceForm } : s);
                        } else {
                          // Add mode
                          const newServiceObj = {
                            id: `srv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                            nombre: newServiceForm.nombre.trim(),
                            precio: newServiceForm.precio,
                            descripcion: newServiceForm.descripcion.trim(),
                            estado: newServiceForm.estado as 'activo' | 'inactivo',
                            emoji: newServiceForm.emoji.trim() || '✨',
                            tipoCobro: newServiceForm.tipoCobro || 'por_estadia'
                          };
                          nextList = [...currentList, newServiceObj];
                        }

                        setEditingProperty({ ...editingProperty, serviciosDetallados: nextList });
                        setNewServiceForm({ id: '', nombre: '', precio: 0, descripcion: '', estado: 'activo', emoji: '', tipoCobro: 'por_estadia' });
                      }}
                      variant="primary" size="sm" className="h-8 w-full sm:w-auto"
                    >
                      {newServiceForm.id ? "Actualizar" : "Agregar"}
                    </Button>
                  </div>
                </div>
              </div>
            )}
            </StepPanel>

            {/* ACCIONES */}
            <StepActions step={propStepper.step} total={3} onCancel={() => setShowPropertyModal(false)} onBack={propStepper.back} onNext={propStepper.next} submitLabel="Publicar Propiedad" />

          </form>
        
      </Modal>
      )}

      {/* CRUD MODAL: ADD / EDIT ROOM */}
      {showRoomModal && editingRoom && (
        <Modal
        open
        onClose={() => setShowRoomModal(false)}
        size="lg"
        bodyClassName="p-0"
        header={
          <div className="flex justify-between items-center gap-3 px-6 py-4">
              <h4 className="font-semibold text-neutral-800">Administrar Habitación</h4>
              <Button onClick={() => setShowRoomModal(false)} variant="icon">
                <X className="w-5 h-5" />
              </Button>
            </div>
        }
      >
          <StepIndicator steps={STEPS_ROOM} current={roomStepper.step} onGo={roomStepper.goTo} />
          <form ref={roomStepper.formRef} onSubmit={roomStepper.wrapSubmit(handleRoomSubmit)} className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              
            <StepPanel step={1} current={roomStepper.step}>
              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Hotel Destinatario:</label>
                <SelectPicker label="Hotel Destinatario"
                  disabled={!(isSuper || activeUser.rol === 'hotel_admin') || allowedHotels.length <= 1}
                  value={editingRoom.hotelId}
                  onChange={(e) => setEditingRoom({ ...editingRoom, hotelId: e.target.value })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg bg-white disabled:bg-neutral-50 disabled:text-neutral-500 focus:outline-none cursor-pointer"
                >
                  {!allowedOnlyHotels.some(h => h.id === editingRoom.hotelId) && (
                    <option value={editingRoom.hotelId}>
                     {hotels.find(h => h.id === editingRoom.hotelId)?.nombre || `Establecimiento (${editingRoom.hotelId})`}
                    </option>
                  )}
                  {allowedOnlyHotels.map(h => (
                     <option key={h.id} value={h.id}>{h.nombre}</option>
                  ))}
                </SelectPicker>
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Número de Suite / Cuarto:</label>
                <input
                  type="text" required
                  value={editingRoom.numero}
                  onChange={(e) => setEditingRoom({ ...editingRoom, numero: e.target.value })}
                  placeholder="Ej: 304"
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Nivel Estructural (Tipo):</label>
                <SelectPicker label="Nivel Estructural (Tipo)"
                  value={editingRoom.tipo}
                  onChange={(e) => setEditingRoom({ ...editingRoom, tipo: e.target.value as any })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none cursor-pointer"
                >
                  <option value="Estándar">Estándar</option>
                  <option value="Doble">Doble</option>
                  <option value="Triple">Triple</option>
                  <option value="Suite">Suite</option>
                  <option value="Suite Presidencial">Suite Presidencial</option>
                </SelectPicker>
              </div>

              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Nombre Comercial:</label>
                <input
                  type="text" required
                  value={editingRoom.nombre}
                  onChange={(e) => setEditingRoom({ ...editingRoom, nombre: e.target.value })}
                  placeholder="Ej: Deluxe Double King Panoramic"
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div className="col-span-2">
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Descripción del Cuarto:</label>
                <textarea
                  required
                  value={editingRoom.descripcion}
                  onChange={(e) => setEditingRoom({ ...editingRoom, descripcion: e.target.value })}
                  className="w-full h-16 text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>
            </StepPanel>

            <StepPanel step={2} current={roomStepper.step}>
              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Precio por noche ($ USD):</label>
                <input
                  type="number" required
                  value={editingRoom.precio === 0 ? '' : editingRoom.precio}
                  onChange={(e) => setEditingRoom({ ...editingRoom, precio: parseInt(e.target.value) || 0 })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Capacidad (Personas):</label>
                <input
                  type="number" required
                  value={editingRoom.capacidad === 0 ? '' : editingRoom.capacidad}
                  onChange={(e) => setEditingRoom({ ...editingRoom, capacidad: parseInt(e.target.value) || 0 })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Cantidad de camas:</label>
                <input
                  type="number" required
                  value={editingRoom.camas === 0 ? '' : editingRoom.camas}
                  onChange={(e) => setEditingRoom({ ...editingRoom, camas: parseInt(e.target.value) || 0 })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg focus:outline-none"
                />
              </div>

              <div>
                <label className="text-micro font-semibold text-neutral-500 block mb-1">Estado Operativo Inicial:</label>
                <SelectPicker label="Estado Operativo Inicial"
                  value={editingRoom.estado}
                  onChange={(e) => setEditingRoom({ ...editingRoom, estado: e.target.value as RoomStatus })}
                  className="w-full text-xs border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none cursor-pointer"
                >
                  <option value="disponible">Disponible</option>
                  <option value="reservado">Reservado</option>
                  <option value="ocupado">Ocupado</option>
                  <option value="mantenimiento">Mantenimiento</option>
                </SelectPicker>
              </div>

              <div className="flex flex-col justify-end pb-1.5 pl-0.5">
                <label className="text-micro font-bold text-neutral-400 block uppercase tracking-wider mb-2">IVA de la Habitación:</label>
                <label className="relative inline-flex items-center cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={editingRoom.adicionarIva !== false}
                    onChange={(e) => setEditingRoom({ ...editingRoom, adicionarIva: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-8 h-4.5 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2.5px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-teal-600"></div>
                  <span className="ml-2 text-xs font-semibold text-neutral-700">
                    {editingRoom.adicionarIva !== false ? 'Sumar IVA al precio' : 'Precio ya incluye IVA'}
                  </span>
                </label>
              </div>
            </StepPanel>

            <StepPanel step={3} current={roomStepper.step}>
              {/* Servicios y Comodidades Incluidas en la Habitación */}
              <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <div className="flex justify-between items-center pb-2 border-b border-neutral-200 ">
                  <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide">
                    Servicios y Comodidades Incluidas en la Habitación ({(editingRoom.servicios || []).length})
                  </span>
                  <span className="text-micro text-neutral-400 font-medium">Ej: Ducha Lluvia, TV Smart, Aire Acondicionado</span>
                </div>

                {/* Input para añadir servicio personalizado */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Escribe una comodidad (Ej: Jacuzzi, Caja Fuerte, Minibar...)"
                    id="newRoomServiceInput"
                    className="flex-1 text-xs border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = (e.currentTarget.value || '').trim();
                        if (val) {
                          const current = editingRoom.servicios || [];
                          if (!current.includes(val)) {
                            setEditingRoom({ ...editingRoom, servicios: [...current, val] });
                          }
                          e.currentTarget.value = '';
                        }
                      }
                    }}
                  />
                  <Button
                    type="button"
                    onClick={() => {
                      const input = document.getElementById('newRoomServiceInput') as HTMLInputElement;
                      if (input && input.value.trim()) {
                        const val = input.value.trim();
                        const current = editingRoom.servicios || [];
                        if (!current.includes(val)) {
                          setEditingRoom({ ...editingRoom, servicios: [...current, val] });
                        }
                        input.value = '';
                      }
                    }}
                    variant="primary" size="md"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar
                  </Button>
                </div>

                {/* Badges sugeridos de un clic */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-micro text-neutral-400 font-medium">Sugerencias rápidas:</span>
                  {['Ducha Lluvia', 'TV Smart', 'Aire Acondicionado', 'Wifi de Alta Velocidad', 'Jacuzzi', 'Caja Fuerte', 'Minibar', 'Vista a la Ciudad', 'Balcón Privado', 'Escritorio', 'Secador de Pelo'].map((sug) => {
                    const active = (editingRoom.servicios || []).includes(sug);
                    return (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => {
                          const current = editingRoom.servicios || [];
                          if (active) {
                            setEditingRoom({ ...editingRoom, servicios: current.filter(s => s !== sug) });
                          } else {
                            setEditingRoom({ ...editingRoom, servicios: [...current, sug] });
                          }
                        }}
                        className={`text-micro px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-50 border-teal-300 text-teal-800 font-semibold'
                            : 'bg-white border-neutral-200 text-neutral-600 hover:bg-neutral-100'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}{sug}
                      </button>
                    );
                  })}
                </div>

                {/* Tags actualmente agregados */}
                <div className="flex flex-wrap gap-1.5 pt-2">
                  {(!editingRoom.servicios || editingRoom.servicios.length === 0) ? (
                    <span className="text-micro text-neutral-400 italic">No hay servicios ni comodidades asignados a esta habitación.</span>
                  ) : (
                    editingRoom.servicios.map((service, index) => (
                      <span key={index} className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-neutral-200 rounded-lg text-xs font-medium text-neutral-700 shadow-2xs">
                        <span>{service}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const filtered = (editingRoom.servicios || []).filter((_, idx) => idx !== index);
                            setEditingRoom({ ...editingRoom, servicios: filtered });
                          }}
                          className="text-neutral-400 hover:text-danger-600 ml-1 font-bold cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="col-span-2 space-y-3 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
                <div className="flex justify-between items-center pb-2 border-b border-neutral-200 ">
                  <span className="text-micro font-bold text-neutral-700 uppercase tracking-wide">Imágenes y Videos de la Habitación ({(editingRoom.imagenes || []).length}/15)</span>
                  <span className="text-micro text-neutral-400 font-medium">Hasta 15 fotos o videos (mediante enlace o archivo local)</span>
                </div>
                
                {/* Grid of 15 slots containers */}
                <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-8 gap-2">
                  {Array.from({ length: 15 }).map((_, idx) => {
                    const imgUrl = (editingRoom.imagenes || [])[idx];
                    const isVid = imgUrl ? (
                      imgUrl.toLowerCase().endsWith('.mp4') ||
                      imgUrl.toLowerCase().endsWith('.webm') ||
                      imgUrl.toLowerCase().endsWith('.mov') ||
                      imgUrl.includes('youtube.com') ||
                      imgUrl.includes('youtu.be') ||
                      imgUrl.includes('vimeo.com') ||
                      imgUrl.startsWith('data:video/')
                    ) : false;

                    return (
                      <div key={idx} className="relative aspect-video rounded-lg overflow-hidden border border-neutral-200 bg-neutral-200 flex items-center justify-center group overflow-hidden shadow-sm">
                        {imgUrl ? (
                          <>
                            {isVid ? (
                              <div className="w-full h-full bg-neutral-900 flex flex-col items-center justify-center text-white relative">
                                <span className="text-sm">🎥</span>
                                <span className="text-micro uppercase font-bold tracking-tight text-white/80">Video {idx + 1}</span>
                              </div>
                            ) : (
                              <img src={imgUrl} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" referrerPolicy="no-referrer" onError={onImageError} />
                            )}
                            <div className="absolute top-1 left-1 bg-neutral-900/85 text-white font-mono text-micro px-1 rounded-lg">
                              {idx + 1}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const nextImgs = [...(editingRoom.imagenes || [])];
                                nextImgs.splice(idx, 1);
                                setEditingRoom({ ...editingRoom, imagenes: nextImgs });
                              }}
                              className="absolute inset-0 bg-danger-600/90 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-micro font-bold"
                            >
                              Quitar
                            </button>
                          </>
                        ) : (
                          <div className="text-neutral-400 text-micro font-medium p-1 text-center leading-tight">
                            Vacío<br/>
                            <span className="text-neutral-400 text-micro font-mono">#{idx + 1}</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Input link field if we have fewer than 15 images */}
                {(!editingRoom.imagenes || editingRoom.imagenes.length < 15) && (
                  <div className="space-y-2 pt-1 ">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        id="new-room-image-input"
                        placeholder="Pega enlace de foto o video de la habitación (YouTube, Vimeo, mp4)..."
                        className="flex-1 text-micro border border-neutral-200 p-2 rounded-lg bg-white focus:outline-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const input = e.currentTarget;
                            const val = input.value.trim();
                            if (val) {
                              addImageLink('room', val).then(ok => { if (ok) input.value = ''; });
                            }
                          }
                        }}
                      />
                      <Button
                        type="button"
                        onClick={() => {
                          const input = document.getElementById('new-room-image-input') as HTMLInputElement;
                          const val = input?.value?.trim();
                          if (val) {
                            addImageLink('room', val).then(ok => { if (ok && input) input.value = ''; });
                          }
                        }}
                        variant="primary" size="md"
                      >
                        {imageBusy ? 'Copiando…' : 'Agregar Link'}
                      </Button>
                    </div>

                    {/* Direct file upload from internal storage */}
                    <div className="flex items-center justify-between gap-2 p-2 bg-white rounded-lg border border-dashed border-neutral-300">
                      <span className="text-micro font-bold text-neutral-500">¿Subir foto desde el dispositivo? Se guarda en Roomia</span>
                      <label className="flex items-center gap-1 py-1 px-2.5 bg-neutral-900 text-white hover:bg-teal-600 rounded-lg text-micro font-bold cursor-pointer transition-all shadow-sm">
                        <Upload className="w-3 h-3" />
                        <span>{imageBusy ? 'Subiendo…' : 'Elegir Archivo'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={!!imageBusy}
                          className="hidden"
                          onChange={(e) => handleImageUpload(e, 'room')}
                        />
                      </label>
                    </div>

                    {/* Suggestions list of pre-curated gorgeous unsplash bed/suite photos */}
                    <div className="space-y-1.5 animate-fade-in">
                      <p className="text-micro text-neutral-400 font-bold block">Sugerencias estéticas de Roomia (Click para añadir):</p>
                      <div className="flex flex-wrap gap-1">
                        {[
                          { label: 'Cama King Lujo', url: 'https://images.unsplash.com/photo-1618773928121-c32242e63f39?w=800' },
                          { label: 'Suite Imperial', url: 'https://images.unsplash.com/photo-1582719508461-905c673771fd?w=800' },
                          { label: 'Suite Vista Ciudad', url: 'https://images.unsplash.com/photo-1590490360182-c33d57733427?w=800' },
                          { label: 'Estudio Loft', url: 'https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?w=800' },
                          { label: 'Salón de Suite', url: 'https://images.unsplash.com/photo-1598928506311-c55ded91a20c?w=800' }
                        ].map((suggest, sIdx) => {
                          const alreadyHas = (editingRoom.imagenes || []).includes(suggest.url);
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              disabled={alreadyHas}
                              onClick={() => {
                                addImageLink('room', suggest.url);
                              }}
                              className={`px-2 py-1 rounded-lg text-micro font-semibold border transition-all cursor-pointer ${
                                alreadyHas
                                  ? 'bg-neutral-100 text-neutral-300 border-neutral-200 cursor-not-allowed'
                                  : 'bg-white text-neutral-600 border-neutral-200 hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                              }`}
                            >
                              + {suggest.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </StepPanel>

            <StepPanel step={2} current={roomStepper.step}>
              {originalRoomStatus && editingRoom.estado !== originalRoomStatus && (
                <div className="col-span-2 bg-warning-50 border border-warning-200 p-3 rounded-xl space-y-1.5 animate-fade-in text-xs">
                  <label className="text-micro font-bold text-warning-800 block">
                    Detallada Justificación para Huésped con Reserva Activa:
                  </label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Ej: Cambio imprevisto debido a avería técnica... Se reubicará al huésped..."
                    value={roomStatusChangeReason}
                    onChange={(e) => setRoomStatusChangeReason(e.target.value)}
                    className="w-full text-xs p-2 border border-warning-300 rounded-lg bg-white focus:outline-none focus:ring-1 focus:ring-warning-500"
                  />
                </div>
              )}
            </StepPanel>

            </div>

            <StepActions step={roomStepper.step} total={3} onCancel={() => setShowRoomModal(false)} onBack={roomStepper.back} onNext={roomStepper.next} submitLabel="Guardar Habitación" />
          </form>
        
      </Modal>
      )}

      {/* REST STATUS MODIFIER MODAL */}
      {showResStatusModal && selectedResToEdit && (
        <Modal
        open
        onClose={() => setShowResStatusModal(false)}
        size="md"
        bodyClassName="p-6 space-y-4 text-xs"
        header={
          <div className="flex justify-between items-center gap-3 px-5 py-3">
              <h4 className="font-bold text-neutral-800 text-xs">Modificar Estado de Reservación</h4>
              <Button 
                onClick={() => setShowResStatusModal(false)} 
                variant="icon"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
        }
      >
          <div className="space-y-4 text-xs">
            <div>
              <span className="text-micro text-neutral-400 font-bold uppercase block font-mono">ID RESERVACIÓN:</span>
              <span className="text-xs font-mono font-extrabold text-neutral-800">{selectedResToEdit.id}</span>
            </div>

            <div>
              <label className="text-micro font-bold text-neutral-500 block mb-1">Nuevo Estado Destinatario:</label>
              <SelectPicker label="Nuevo Estado Destinatario"
                value={newResStatus}
                onChange={(e) => setNewResStatus(e.target.value as any)}
                className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg bg-white focus:outline-none cursor-pointer font-semibold"
              >
                <option value="pendiente">Pendiente</option>
                <option value="confirmada">Confirmada</option>
                <option value="ocupada">Ocupada</option>
                <option value="finalizada">Finalizada</option>
                <option value="cancelada">Cancelada</option>
              </SelectPicker>
            </div>

            <div>
              <label className="text-micro font-bold text-neutral-500 block mb-1">
                Mensaje explicativo de Justificación para el Cliente (Requerido):
              </label>
              <textarea
                required
                rows={3}
                placeholder="Detalle de forma clara el motivo del cambio operativo. El huésped podrá visualizar este texto en tiempo real en su panel..."
                value={statusChangeMessage}
                onChange={(e) => setStatusChangeMessage(e.target.value)}
                className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-neutral-900"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <Button
              type="button"
              onClick={() => setShowResStatusModal(false)}
              variant="secondary" size="md" className="w-1/2"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (onUpdateReservationStatus) {
                  onUpdateReservationStatus(
                    selectedResToEdit.id,
                    newResStatus,
                    activeUser.nombre,
                    activeUser.rol,
                    statusChangeMessage
                  );
                  setShowResStatusModal(false);
                }
              }}
              disabled={!statusChangeMessage.trim()}
              variant="primary" size="md" className="w-1/2"
            >
              Guardar Cambio
            </Button>
          </div>
        
      </Modal>
      )}

      {/* MODAL: PROCESAR CANCELACIÓN Y REEMBOLSO */}
      {showRefundModal && selectedResForRefund && (() => {
        const guest = users.find(u => u.id === selectedResForRefund.guestId);
        const guestName = guest ? `${guest.nombre} ${guest.apellido}` : 'Huésped Particular';

        const getDaysDiff = (checkInStr: string, requestStr: string) => {
          if (!checkInStr || !requestStr) return 0;
          const checkIn = new Date(checkInStr + 'T00:00:00');
          const request = new Date(requestStr + 'T00:00:00');
          const diffTime = checkIn.getTime() - request.getTime();
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          return diffDays;
        };

        const getRefundCategory = (res: Reservation, requestDate: string) => {
          const montoAbonado = res.montoPagado !== undefined ? res.montoPagado : (res.estado === 'pendiente' ? 0 : res.total);

          if (res.estado === 'pendiente' || montoAbonado <= 0) {
            return {
              percent: 0,
              label: 'Sin pago - Solo Cancelación',
              color: 'bg-warning-50 text-warning-800 border-warning-200',
              applyRefund: false,
              desc: 'No se registró ningún abono. Pasa directo a Cancelada sin reembolso.'
            };
          }

          const days = getDaysDiff(res.fechaEntrada, requestDate);
          
          if (days >= 15) {
            return {
              percent: 100,
              label: 'Reembolso Completo (100%)',
              color: 'bg-success-50 text-success-800 border-success-200',
              applyRefund: true,
              desc: '🟢 Reembolso del 100% de lo abonado. Cancelación temprana sin costo administrativo.'
            };
          } else if (days >= 7) {
            return {
              percent: 50,
              label: 'Reembolso Parcial (50%)',
              color: 'bg-info-50 text-info-800 border-info-200',
              applyRefund: true,
              desc: '🔵 Reembolso del 50% de lo abonado. Retención por bloqueo de habitación.'
            };
          } else if (days >= 3) {
            return {
              percent: 20,
              label: 'Reembolso Mínimo (20%)',
              color: 'bg-warning-50 text-warning-800 border-warning-200',
              applyRefund: true,
              desc: '🟡 Reembolso del 20% de lo abonado. Penalidad moderada por cancelación corta.'
            };
          } else {
            return {
              percent: 0,
              label: 'Penalización Completa (0%)',
              color: 'bg-danger-50 text-danger-800 border-danger-200',
              applyRefund: true,
              desc: '🔴 Reembolso del 0%. No aplica devolución de dinero por cancelación tardía (menos de 3 días).'
            };
          }
        };

        const diag = getRefundCategory(selectedResForRefund, simulatedRequestDate);
        const days = getDaysDiff(selectedResForRefund.fechaEntrada, simulatedRequestDate);
        const montoAbonado = selectedResForRefund.montoPagado !== undefined ? selectedResForRefund.montoPagado : selectedResForRefund.total;
        const refundAmount = ((diag.percent * montoAbonado) / 100).toFixed(2);
        
        return (
          <Modal
        open
        onClose={() => setShowRefundModal(false)}
        size="md"
        bodyClassName="p-6 space-y-4 text-xs"
        header={
          <div className="flex justify-between items-center gap-3 px-5 py-3">
                <h4 className="font-bold text-neutral-800 text-xs">Procesar Cancelación & Reembolso</h4>
                <Button 
                  onClick={() => setShowRefundModal(false)} 
                  variant="icon"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
        }
      >
            <div className="space-y-3 text-xs">
              <div>
                <span className="text-micro text-neutral-400 font-bold uppercase block font-mono">Reserva:</span>
                <span className="text-xs font-mono font-extrabold text-neutral-800">{selectedResForRefund.id} ({guestName})</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-neutral-50 p-2.5 rounded-xl border border-neutral-100 text-micro">
                <div>
                  <span className="text-neutral-400 block">Entrada:</span>
                  <strong className="text-neutral-700 font-bold">{selectedResForRefund.fechaEntrada}</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Monto Total Reserva:</span>
                  <strong className="text-neutral-700 font-bold">${selectedResForRefund.total} USD</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-neutral-50 p-2.5 rounded-xl border border-neutral-100 text-micro">
                <div>
                  <span className="text-neutral-400 block">Monto Abonado:</span>
                  <strong className="text-success-700 font-bold">${montoAbonado} USD</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Saldo Pendiente:</span>
                  <strong className="text-danger-600 font-bold">${selectedResForRefund.montoPendiente !== undefined ? selectedResForRefund.montoPendiente : 0} USD</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 bg-neutral-50 p-2.5 rounded-xl border border-neutral-100 text-micro">
                <div>
                  <span className="text-neutral-400 block">Fecha Solicitud:</span>
                  <strong className="text-neutral-700 font-bold">{simulatedRequestDate}</strong>
                </div>
                <div>
                  <span className="text-neutral-400 block">Días de Anticipación:</span>
                  <strong className="text-neutral-700 font-bold">{days} {days === 1 ? 'día' : 'días'}</strong>
                </div>
              </div>

              <div className="p-3 rounded-xl border space-y-1 bg-neutral-50">
                <span className="text-micro text-neutral-400 font-bold uppercase block font-mono">Diagnóstico del Reembolso:</span>
                <span className={`px-2 py-0.5 rounded-lg text-micro font-bold border ${diag.color} inline-block`}>
                  {diag.label}
                </span>
                <p className="text-micro text-neutral-600 mt-1">
                  {diag.desc}
                </p>
                {selectedResForRefund.estado !== 'pendiente' && diag.percent > 0 && (
                  <div className="text-micro font-bold text-neutral-800 pt-1 border-t border-neutral-200 mt-2 flex justify-between">
                    <span>Monto a Reembolsar:</span>
                    <span className="text-teal-600 font-extrabold">${refundAmount} USD ({diag.percent}%)</span>
                  </div>
                )}
              </div>

              <div>
                <label className="text-micro font-bold text-neutral-500 block mb-1">
                  Nota o Justificación interna de cancelación (Requerido):
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Escribe aquí los detalles del reembolso o por qué se solicita la cancelación..."
                  value={refundNote}
                  onChange={(e) => setRefundNote(e.target.value)}
                  className="w-full text-xs border border-neutral-200 p-2.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-neutral-900 text-neutral-800"
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                onClick={() => setShowRefundModal(false)}
                variant="secondary" size="md" className="w-1/2"
              >
                Cancelar
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (onUpdateReservationStatus) {
                    let calcMessage = "";
                    if (selectedResForRefund.estado === 'pendiente' || montoAbonado <= 0) {
                      calcMessage = `Cancelación directa sin cobro (Reserva estaba Pendiente de Pago o con abonado $0). Nota: ${refundNote}`;
                    } else {
                      calcMessage = `Cancelación con ${days} días de anticipación. Reembolso calculado del ${diag.percent}% ($${refundAmount} USD) sobre el monto abonado ($${montoAbonado} USD). Nota: ${refundNote}`;
                    }
                    onUpdateReservationStatus(
                      selectedResForRefund.id,
                      'cancelada',
                      activeUser.nombre,
                      activeUser.rol,
                      calcMessage
                    );
                    notify.success("Cancelación y reembolso procesados.");
                    setShowRefundModal(false);
                    setSelectedResForRefund(null);
                  }
                }}
                disabled={!refundNote.trim()}
                variant="primary" size="md" className="w-1/2"
              >
                Confirmar Procesamiento
              </Button>
            </div>
          
      </Modal>
        );
      })()}

      {/* 📈 GESTIÓN DE TARIFAS Y VARIACIONES DE PRECIOS MODAL */}
      {showVariationsModal && selectedRoomForVariations && (
        <Modal
        open
        onClose={() => {
                  setShowVariationsModal(false);
                  setSelectedRoomForVariations(null);
                }}
        size="lg"
        bodyClassName="p-0"
        header={
          <div className="flex justify-between items-center gap-3 px-6 py-4">
              <div>
                <h4 className="font-bold text-neutral-800 text-sm flex items-center gap-1.5 pt-1.5">
                  <TrendingUp className="w-4 h-4 text-teal-600" />
                  Precios Variables por Fechas y Fines de Semana
                </h4>
                <p className="text-micro text-neutral-400">Habitación #{selectedRoomForVariations.numero} - {selectedRoomForVariations.nombre}</p>
              </div>
              <Button 
                onClick={() => {
                  setShowVariationsModal(false);
                  setSelectedRoomForVariations(null);
                }} 
                variant="icon"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>
        }
      >
          <div className="p-6 space-y-6">
            {/* RESUMEN PRECIO BASE */}
            <div className="bg-neutral-50 p-4 rounded-xl border border-neutral-200 flex justify-between items-center">
              <div>
                <span className="text-micro text-neutral-400 block font-bold uppercase tracking-wider ">TARIFA ESTÁNDAR BASE</span>
                <span className="text-xs text-neutral-600 italic">Precio base establecido por la administración de la suite</span>
              </div>
              <div className="text-right">
                <span className="font-mono text-lg font-bold text-teal-800">${selectedRoomForVariations.precio} USD</span>
                <span className="text-micro text-neutral-400 block font-mono">por noche</span>
              </div>
            </div>

            {/* LIST OF CURRENT VARIATIONS */}
            <div className="space-y-2.5">
              <span className="text-xs font-bold text-neutral-700 block">Reglas de Variación de Tarifas Activas:</span>
              
              {roomPriceVariations.filter(v => v.roomId === selectedRoomForVariations.id).length === 0 ? (
                <div className="bg-warning-50/50 rounded-xl p-4 text-center border border-dashed border-warning-200 text-neutral-500 text-micro italic">
                  Sin tarifas variables configuradas. La habitación cobrará siempre la tarifa base estándar (${selectedRoomForVariations.precio} USD).
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {roomPriceVariations
                    .filter(v => v.roomId === selectedRoomForVariations.id)
                    .map(variation => (
                      <div key={variation.id} className="bg-white p-3 rounded-xl border border-neutral-200 flex justify-between items-center gap-3 hover:bg-neutral-50 shrink-0">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            {variation.isWeekend ? (
                              <span className="bg-neutral-50 text-neutral-700 border border-neutral-100 px-1.5 py-0.5 rounded-lg text-micro font-bold uppercase font-mono">
                                Fines de Semana (Sáb/Dom/Vie)
                              </span>
                            ) : (
                              <span className="bg-info-50 text-info-700 border border-info-100 px-1.5 py-0.5 rounded-lg text-micro font-bold uppercase font-mono flex items-center gap-1">
                                <span>{variation.fecha}</span>
                                {variation.isAlways && (
                                  <span className="bg-teal-100 text-teal-800 px-1 py-0.2 rounded-full text-micro font-extrabold uppercase">Anual</span>
                                )}
                              </span>
                            )}
                            <span className="text-xs font-mono font-bold text-neutral-800">${variation.precio} USD</span>
                          </div>
                          <p className="text-micro text-neutral-400 mt-0.5 italic">"Motivo: {variation.motivo || 'Variación por fecha especial'}"</p>
                        </div>

                        <Button
                          onClick={() => {
                            if (onDeleteRoomPriceVariation) {
                              onDeleteRoomPriceVariation(variation.id);
                            }
                          }}
                          variant="icon"
                          title="Eliminar regla"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* FORM TO ADD NEW VARIATION RATE */}
            <div className="bg-neutral-50/70 p-4 rounded-xl border border-dashed border-neutral-200 space-y-3.5">
              <span className="text-xs font-bold text-neutral-800 flex items-center gap-1">
                <Plus className="w-4 h-4 text-teal-600" />
                Agregar Nueva Tarifa de Variación
              </span>

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1">Tipo de Regla:</label>
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-neutral-700">
                      <input
                        type="radio"
                        name="ruleType"
                        checked={!newVarIsWeekend}
                        onChange={() => setNewVarIsWeekend(false)}
                        className="accent-teal-600"
                      />
                      <span>Fecha Específica (Holidays/Festivos)</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-neutral-700">
                      <input
                        type="radio"
                        name="ruleType"
                        checked={newVarIsWeekend}
                        onChange={() => setNewVarIsWeekend(true)}
                        className="accent-teal-600"
                      />
                      <span>Fin de Semana</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1">Precio Por Noche (USD):</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newVarPrice}
                    onChange={(e) => setNewVarPrice(Math.max(1, parseInt(e.target.value) || 0))}
                    className="w-full border border-neutral-200 bg-white p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500 text-xs text-neutral-800 font-mono font-extrabold"
                  />
                </div>

                {!newVarIsWeekend ? (
                  <div className="space-y-3">
                    <div>
                      <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1">Añadir Fecha de la Regla:</label>
                      <input
                        type="date"
                        value={newVarDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewVarDate(val);
                          if (val && !newVarDates.includes(val)) {
                            setNewVarDates(prev => [...prev, val].sort());
                            setNewVarDate(''); // Clear so they can select another date seamlessly
                          }
                        }}
                        className="w-full border border-neutral-200 bg-white p-1.5 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500 text-xs font-mono text-neutral-800 cursor-pointer"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1 text-neutral-400">Fecha de Aplicación:</label>
                    <input
                      type="text"
                      disabled
                      value="Fin de Semana (Vie, Sáb, Dom)"
                      className="w-full border border-neutral-100 bg-neutral-100/50 p-2 rounded-lg text-xs text-neutral-400 italic cursor-not-allowed font-medium"
                    />
                  </div>
                )}

                {!newVarIsWeekend && (
                  <div className="col-span-2 flex items-center justify-between bg-teal-50/40 p-2.5 rounded-lg border border-teal-100">
                    <div className="space-y-0.5">
                      <span className="text-micro font-bold text-teal-900 block ">Repetir Anualmente ("Siempre")</span>
                      <span className="text-micro text-neutral-400 block font-medium">Si se marca, aplica todos los años para el mismo día y mes (ej. Navidad, Carnavales).</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newVarIsAlways}
                        onChange={(e) => setNewVarIsAlways(e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-8 h-4.5 bg-neutral-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-neutral-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-teal-600"></div>
                      <span className="ml-2 text-micro font-bold text-neutral-700">
                        {newVarIsAlways ? 'Siempre' : 'Solo una vez'}
                      </span>
                    </label>
                  </div>
                )}

                {!newVarIsWeekend && (
                  <div className="col-span-2 space-y-1 bg-neutral-100/45 p-2 rounded-lg border border-neutral-200/60">
                    <label className="text-micro font-extrabold text-neutral-500 uppercase tracking-wider block">
                      Días Seleccionados ({newVarDates.length}):
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {newVarDates.length === 0 ? (
                        <span className="text-micro text-neutral-400 italic">Selecciona uno o varios días arriba.</span>
                      ) : (
                        newVarDates.map(date => (
                          <span key={date} className="bg-teal-50 text-teal-700 font-bold px-2 py-0.5 rounded-lg border border-teal-200 text-micro flex items-center gap-1">
                            {date}
                            <button
                              type="button"
                              onClick={() => setNewVarDates(prev => prev.filter(d => d !== date))}
                              className="text-teal-500 hover:text-teal-800 font-bold ml-1 cursor-pointer text-xs focus:outline-none"
                            >
                              ×
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                )}

                <div className="col-span-2">
                  <label className="text-micro font-bold text-neutral-500 uppercase tracking-wider block mb-1">Motivo / Temporada Especial:</label>
                  <input
                    type="text"
                    required
                    placeholder={newVarIsWeekend ? "Ej: Recargo por fin de semana" : "Ej: Temporada alta Navidad"}
                    value={newVarMotivo}
                    onChange={(e) => setNewVarMotivo(e.target.value)}
                    className="w-full border border-neutral-200 bg-white p-2 rounded-lg focus:outline-none focus:ring-1 focus:ring-teal-500 text-xs text-neutral-800"
                  />
                </div>
              </div>

              <Button
                type="button"
                onClick={() => {
                  if (!newVarPrice || newVarPrice <= 0) {
                    notify.warning("El precio especial es obligatorio y debe ser mayor a 0.");
                    return;
                  }
                  if (!newVarIsWeekend && newVarDates.length === 0) {
                    notify.warning("Selecciona al menos un día de aplicación.");
                    return;
                  }
                  if (!newVarMotivo.trim()) {
                    notify.warning("Escribe el motivo o la temporada especial.");
                    return;
                  }

                  if (onSaveRoomPriceVariation && selectedRoomForVariations) {
                    if (newVarIsWeekend) {
                      const newVar: RoomPriceVariation = {
                        id: `VAR-WKEN-${selectedRoomForVariations.id}`,
                        roomId: selectedRoomForVariations.id,
                        hotelId: selectedRoomForVariations.hotelId,
                        fecha: undefined,
                        isWeekend: true,
                        precio: newVarPrice,
                        motivo: newVarMotivo
                      };
                      onSaveRoomPriceVariation(newVar);
                    } else {
                      newVarDates.forEach(date => {
                        const newVar: RoomPriceVariation = {
                          id: `VAR-DATE-${selectedRoomForVariations.id}-${date}`,
                          roomId: selectedRoomForVariations.id,
                          hotelId: selectedRoomForVariations.hotelId,
                          fecha: date,
                          isWeekend: false,
                          precio: newVarPrice,
                          motivo: newVarMotivo,
                          isAlways: newVarIsAlways
                        };
                        onSaveRoomPriceVariation(newVar);
                      });
                    }
                    
                    // Refresh inputs safely
                    setNewVarDate('');
                    setNewVarDates([]);
                    setNewVarMotivo('');
                    setNewVarIsAlways(false);
                  }
                }}
                variant="primary" size="sm" className="w-full block"
              >
                Establecer Precio Variable
              </Button>
            </div>

          </div>

          <div className="px-6 py-4 border-t border-neutral-100 flex bg-neutral-50 rounded-b-2xl">
            <Button
              type="button"
              onClick={() => {
                setShowVariationsModal(false);
                setSelectedRoomForVariations(null);
              }}
              variant="primary" size="md" className="w-full"
            >
              Cerrar Panel de Tarifas
            </Button>
          </div>

        
      </Modal>
      )}

      {/* SINCRONIZACIÓN DE CALENDARIOS iCAL (AIRBNB / BOOKING) */}
      {icalTarget && (
        <IcalSyncModal
          hotel={icalTarget.hotel}
          room={icalTarget.room}
          feeds={icalFeeds}
          blocks={externalBlocks}
          canManage={canManageIcal(icalTarget.hotel.id)}
          onClose={() => setIcalTarget(null)}
          onChanged={async () => { if (onRefreshIcal) await onRefreshIcal(); }}
        />
      )}

    </div>
  );
}