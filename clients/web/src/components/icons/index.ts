/*
 * The app's icon set: Font Awesome Free (solid + brands), plus hand-drawn icons for shapes FA only ships in Pro.
 * Names are kept stable so screens import icons by what they show, not by library.
 */
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import {
  faArrowDown,
  faArrowLeft,
  faArrowRight,
  faArrowTrendUp,
  faArrowUp,
  faArrowUpFromBracket,
  faArrowUpRightFromSquare,
  faArrowsRotate,
  faBan,
  faBarcode,
  faBars,
  faBell,
  faBolt,
  faBox,
  faBoxArchive,
  faBuilding,
  faBuildingColumns,
  faBullhorn,
  faCalendarCheck,
  faCalendarPlus,
  faCamera,
  faCartShopping,
  faChartColumn,
  faChartLine,
  faCheck,
  faCheckDouble,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faCircleCheck,
  faCircleExclamation,
  faCircleNotch,
  faCirclePause,
  faCirclePlay,
  faCircleUser,
  faCircleXmark,
  faClock,
  faClockRotateLeft,
  faCloudArrowUp,
  faBook,
  faCodeBranch,
  faSitemap,
  faCoins,
  faCommentDots,
  faCopy,
  faCreditCard,
  faCrown,
  faCube,
  faCubes,
  faDatabase,
  faDiagramProject,
  faDownload,
  faEnvelope,
  faEnvelopeOpen,
  faEraser,
  faExpand,
  faEye,
  faEyeSlash,
  faFileCirclePlus,
  faFileCsv,
  faFileExcel,
  faFileLines,
  faFilePdf,
  faFilter,
  faFloppyDisk,
  faFont,
  faGear,
  faGripVertical,
  faHandBackFist,
  faHeadset,
  faHeartPulse,
  faHourglassHalf,
  faHourglassStart,
  faImage,
  faInbox,
  faIndustry,
  faKey,
  faLanguage,
  faLayerGroup,
  faLink,
  faListUl,
  faLocationDot,
  faLock,
  faMagnifyingGlass,
  faMedal,
  faMessage,
  faMinus,
  faMobileScreen,
  faMoneyBillWave,
  faMoon,
  faPaperPlane,
  faPaperclip,
  faPause,
  faPen,
  faPenToSquare,
  faPhone,
  faPlay,
  faPlus,
  faPrint,
  faQrcode,
  faReceipt,
  faReply,
  faRightFromBracket,
  faRightToBracket,
  faRotateLeft,
  faRotateRight,
  faRuler,
  faScaleBalanced,
  faServer,
  faSliders,
  faSquare,
  faSquareCheck,
  faStamp,
  faStethoscope,
  faStopwatch,
  faSun,
  faTableCells,
  faTableCellsLarge,
  faTableColumns,
  faTag,
  faTicket,
  faTooth,
  faTrashCan,
  faTriangleExclamation,
  faTruck,
  faUpload,
  faUserCheck,
  faUserPlus,
  faUsers,
  faWallet,
  faWaveSquare,
  faWrench,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { customIcon, faIcon } from './createIcon'
import { ALARM, ARROW_UP_RIGHT, SHIELD_CHECK, SHIELD_WARNING, WARNING_OCTAGON } from './customPaths'

export type { IconComponent, IconProps } from './createIcon'

export const Alarm = customIcon(ALARM, 'Alarm')
export const Archive = faIcon(faBoxArchive, 'Archive')
export const ArrowBendUpLeft = faIcon(faReply, 'ArrowBendUpLeft')
export const ArrowClockwise = faIcon(faRotateRight, 'ArrowClockwise')
export const ArrowCounterClockwise = faIcon(faRotateLeft, 'ArrowCounterClockwise')
export const ArrowDown = faIcon(faArrowDown, 'ArrowDown')
export const ArrowLeft = faIcon(faArrowLeft, 'ArrowLeft')
export const ArrowRight = faIcon(faArrowRight, 'ArrowRight')
export const ArrowSquareOut = faIcon(faArrowUpRightFromSquare, 'ArrowSquareOut')
export const ArrowUp = faIcon(faArrowUp, 'ArrowUp')
export const ArrowUpRight = customIcon(ARROW_UP_RIGHT, 'ArrowUpRight')
export const ArrowsClockwise = faIcon(faArrowsRotate, 'ArrowsClockwise')
export const ArrowsOut = faIcon(faExpand, 'ArrowsOut')
export const Bank = faIcon(faBuildingColumns, 'Bank')
export const Barcode = faIcon(faBarcode, 'Barcode')
export const Bell = faIcon(faBell, 'Bell')
export const BellRinging = faIcon(faBell, 'BellRinging')
export const Buildings = faIcon(faBuilding, 'Buildings')
export const CalendarCheck = faIcon(faCalendarCheck, 'CalendarCheck')
export const CalendarPlus = faIcon(faCalendarPlus, 'CalendarPlus')
export const Camera = faIcon(faCamera, 'Camera')
export const CaretDown = faIcon(faChevronDown, 'CaretDown')
export const CaretLeft = faIcon(faChevronLeft, 'CaretLeft')
export const CaretRight = faIcon(faChevronRight, 'CaretRight')
export const ChartBar = faIcon(faChartColumn, 'ChartBar')
export const ChartLineUp = faIcon(faChartLine, 'ChartLineUp')
export const ChatCircleDots = faIcon(faCommentDots, 'ChatCircleDots')
export const ChatCircleText = faIcon(faMessage, 'ChatCircleText')
export const Check = faIcon(faCheck, 'Check')
export const CheckCircle = faIcon(faCircleCheck, 'CheckCircle')
export const CheckSquare = faIcon(faSquareCheck, 'CheckSquare')
export const Checks = faIcon(faCheckDouble, 'Checks')
export const CircleNotch = faIcon(faCircleNotch, 'CircleNotch')
export const Clock = faIcon(faClock, 'Clock')
export const ClockCountdown = faIcon(faStopwatch, 'ClockCountdown')
export const ClockCounterClockwise = faIcon(faClockRotateLeft, 'ClockCounterClockwise')
export const CloudArrowUp = faIcon(faCloudArrowUp, 'CloudArrowUp')
export const Coins = faIcon(faCoins, 'Coins')
export const Copy = faIcon(faCopy, 'Copy')
export const CreditCard = faIcon(faCreditCard, 'CreditCard')
export const Crown = faIcon(faCrown, 'Crown')
export const Cube = faIcon(faCube, 'Cube')
export const CubeTransparent = faIcon(faCubes, 'CubeTransparent')
export const CurrencyCircleDollar = faIcon(faMoneyBillWave, 'CurrencyCircleDollar')
export const CurrencyDollar = faIcon(faMoneyBillWave, 'CurrencyDollar')
export const Database = faIcon(faDatabase, 'Database')
export const DeviceMobile = faIcon(faMobileScreen, 'DeviceMobile')
export const DotsSixVertical = faIcon(faGripVertical, 'DotsSixVertical')
export const DownloadSimple = faIcon(faDownload, 'DownloadSimple')
export const EnvelopeSimple = faIcon(faEnvelope, 'EnvelopeSimple')
export const EnvelopeSimpleOpen = faIcon(faEnvelopeOpen, 'EnvelopeSimpleOpen')
export const Eraser = faIcon(faEraser, 'Eraser')
export const Export = faIcon(faArrowUpFromBracket, 'Export')
export const Eye = faIcon(faEye, 'Eye')
export const EyeSlash = faIcon(faEyeSlash, 'EyeSlash')
export const Factory = faIcon(faIndustry, 'Factory')
export const FileCsv = faIcon(faFileCsv, 'FileCsv')
export const FilePdf = faIcon(faFilePdf, 'FilePdf')
export const FilePlus = faIcon(faFileCirclePlus, 'FilePlus')
export const FileText = faIcon(faFileLines, 'FileText')
export const FileXls = faIcon(faFileExcel, 'FileXls')
export const FloppyDisk = faIcon(faFloppyDisk, 'FloppyDisk')
export const FlowArrow = faIcon(faDiagramProject, 'FlowArrow')
export const Funnel = faIcon(faFilter, 'Funnel')
export const Gear = faIcon(faGear, 'Gear')
export const GearSix = faIcon(faGear, 'GearSix')
export const GitBranch = faIcon(faCodeBranch, 'GitBranch')
export const GridFour = faIcon(faTableCellsLarge, 'GridFour')
export const HandGrabbing = faIcon(faHandBackFist, 'HandGrabbing')
export const HardDrives = faIcon(faServer, 'HardDrives')
export const Headset = faIcon(faHeadset, 'Headset')
export const Heartbeat = faIcon(faHeartPulse, 'Heartbeat')
export const HourglassHigh = faIcon(faHourglassStart, 'HourglassHigh')
export const HourglassMedium = faIcon(faHourglassHalf, 'HourglassMedium')
export const ImageSquare = faIcon(faImage, 'ImageSquare')
export const Kanban = faIcon(faTableColumns, 'Kanban')
export const Key = faIcon(faKey, 'Key')
export const Lightning = faIcon(faBolt, 'Lightning')
export const LinkSimple = faIcon(faLink, 'LinkSimple')
export const List = faIcon(faBars, 'List')
export const ListBullets = faIcon(faListUl, 'ListBullets')
export const Lock = faIcon(faLock, 'Lock')
export const LockKey = faIcon(faLock, 'LockKey')
export const LockSimple = faIcon(faLock, 'LockSimple')
export const MagnifyingGlass = faIcon(faMagnifyingGlass, 'MagnifyingGlass')
export const MapPin = faIcon(faLocationDot, 'MapPin')
export const Medal = faIcon(faMedal, 'Medal')
export const Megaphone = faIcon(faBullhorn, 'Megaphone')
export const Minus = faIcon(faMinus, 'Minus')
export const Moon = faIcon(faMoon, 'Moon')
export const MoonStars = faIcon(faMoon, 'MoonStars')
export const NotePencil = faIcon(faPenToSquare, 'NotePencil')
export const Package = faIcon(faBox, 'Package')
export const PaperPlaneTilt = faIcon(faPaperPlane, 'PaperPlaneTilt')
export const Paperclip = faIcon(faPaperclip, 'Paperclip')
export const Pause = faIcon(faPause, 'Pause')
export const PauseCircle = faIcon(faCirclePause, 'PauseCircle')
export const PencilSimple = faIcon(faPen, 'PencilSimple')
export const Phone = faIcon(faPhone, 'Phone')
export const Play = faIcon(faPlay, 'Play')
export const PlayCircle = faIcon(faCirclePlay, 'PlayCircle')
export const Plus = faIcon(faPlus, 'Plus')
export const Printer = faIcon(faPrint, 'Printer')
export const Prohibit = faIcon(faBan, 'Prohibit')
export const Pulse = faIcon(faWaveSquare, 'Pulse')
export const QrCode = faIcon(faQrcode, 'QrCode')
export const Receipt = faIcon(faReceipt, 'Receipt')
export const Ruler = faIcon(faRuler, 'Ruler')
export const Scales = faIcon(faScaleBalanced, 'Scales')
export const ShieldCheck = customIcon(SHIELD_CHECK, 'ShieldCheck')
export const ShieldWarning = customIcon(SHIELD_WARNING, 'ShieldWarning')
export const ShoppingCart = faIcon(faCartShopping, 'ShoppingCart')
export const SignIn = faIcon(faRightToBracket, 'SignIn')
export const SignOut = faIcon(faRightFromBracket, 'SignOut')
export const Sliders = faIcon(faSliders, 'Sliders')
export const SlidersHorizontal = faIcon(faSliders, 'SlidersHorizontal')
export const Square = faIcon(faSquare, 'Square')
export const SquaresFour = faIcon(faTableCells, 'SquaresFour')
export const Stack = faIcon(faLayerGroup, 'Stack')
export const Stamp = faIcon(faStamp, 'Stamp')
export const Stethoscope = faIcon(faStethoscope, 'Stethoscope')
export const Sun = faIcon(faSun, 'Sun')
export const SunHorizon = faIcon(faSun, 'SunHorizon')
export const Tag = faIcon(faTag, 'Tag')
export const TextT = faIcon(faFont, 'TextT')
export const Ticket = faIcon(faTicket, 'Ticket')
export const Tooth = faIcon(faTooth, 'Tooth')
export const Translate = faIcon(faLanguage, 'Translate')
export const Trash = faIcon(faTrashCan, 'Trash')
export const Tray = faIcon(faInbox, 'Tray')
export const TrendUp = faIcon(faArrowTrendUp, 'TrendUp')
export const Truck = faIcon(faTruck, 'Truck')
export const UploadSimple = faIcon(faUpload, 'UploadSimple')
export const UserCheck = faIcon(faUserCheck, 'UserCheck')
export const UserCircle = faIcon(faCircleUser, 'UserCircle')
export const UserPlus = faIcon(faUserPlus, 'UserPlus')
export const UsersThree = faIcon(faUsers, 'UsersThree')
export const Wallet = faIcon(faWallet, 'Wallet')
export const Warning = faIcon(faTriangleExclamation, 'Warning')
export const WarningCircle = faIcon(faCircleExclamation, 'WarningCircle')
export const WarningOctagon = customIcon(WARNING_OCTAGON, 'WarningOctagon')
export const WhatsappLogo = faIcon(faWhatsapp, 'WhatsappLogo')
export const Wrench = faIcon(faWrench, 'Wrench')
export const X = faIcon(faXmark, 'X')
export const XCircle = faIcon(faCircleXmark, 'XCircle')
export const Notebook = faIcon(faBook, 'Notebook')
export const TreeStructure = faIcon(faSitemap, 'TreeStructure')
