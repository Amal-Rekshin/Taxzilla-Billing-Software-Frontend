import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, EyeOff, GripVertical, Lock } from 'lucide-react';
import React from 'react';
import {
  COLUMN_CATALOG,
  LOCKED_COLUMNS,
  MAX_VISIBLE_COLUMNS,
  MIN_VISIBLE_COLUMNS,
} from '../templateCatalog';

function SortableColumnItem({
  col,
  onToggleVisibility,
  onLabelChange,
  canToggleOff,
  canToggleOn,
}) {
  const isLocked = LOCKED_COLUMNS.includes(col.key);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: col.key });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 20 : 1,
    opacity: isDragging ? 0.7 : 1,
  };

  const catalogMeta = COLUMN_CATALOG.find((c) => c.key === col.key) || {};

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 p-2.5 rounded-lg border transition ${
        col.visible
          ? 'bg-white border-slate-200 shadow-2xs'
          : 'bg-slate-50/70 border-dashed border-slate-200 opacity-60'
      }`}
    >
      {/* Drag handle */}
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing p-1 rounded hover:bg-slate-100"
        title="Drag to reorder column position"
      >
        <GripVertical className="w-4 h-4" />
      </button>

      {/* Visibility Toggle */}
      {isLocked ? (
        <span
          className="p-1 text-purple-700 bg-purple-50 rounded"
          title="Mandatory GST invoice column (Locked)"
        >
          <Lock className="w-4 h-4" />
        </span>
      ) : (
        <button
          type="button"
          onClick={() => onToggleVisibility(col.key)}
          disabled={col.visible ? !canToggleOff : !canToggleOn}
          className={`p-1 rounded cursor-pointer transition ${
            col.visible
              ? 'text-purple-600 hover:bg-purple-50'
              : 'text-slate-400 hover:bg-slate-100'
          }`}
          title={col.visible ? 'Hide column' : 'Show column'}
        >
          {col.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      )}

      {/* Editable Label */}
      <div className="flex-1 min-w-0">
        <input
          type="text"
          value={col.label || ''}
          onChange={(e) => onLabelChange(col.key, e.target.value)}
          className="w-full text-xs font-semibold text-slate-800 bg-transparent hover:bg-slate-50 focus:bg-white focus:ring-1 focus:ring-purple-500 rounded px-1.5 py-0.5 border border-transparent hover:border-slate-300 focus:border-purple-500 outline-none transition"
          placeholder={catalogMeta.label || col.key}
        />
        <div className="flex items-center gap-1.5 text-[10px] text-slate-400 px-1.5">
          <span>{catalogMeta.description || col.key}</span>
          <span>•</span>
          <span>Width: {col.width || catalogMeta.defaultWidth}</span>
        </div>
      </div>

      {isLocked && (
        <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full border border-purple-200">
          Locked
        </span>
      )}
    </div>
  );
}

export default function ColumnsPanel({ columns = [], onChange }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const visibleCount = columns.filter((c) => c.visible || LOCKED_COLUMNS.includes(c.key)).length;
  const canToggleOff = visibleCount > MIN_VISIBLE_COLUMNS;
  const canToggleOn = visibleCount < MAX_VISIBLE_COLUMNS;

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = columns.findIndex((c) => c.key === active.id);
    const newIndex = columns.findIndex((c) => c.key === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      onChange(arrayMove(columns, oldIndex, newIndex));
    }
  };

  const handleToggleVisibility = (key) => {
    if (LOCKED_COLUMNS.includes(key)) return;
    const updated = columns.map((col) => {
      if (col.key !== key) return col;
      return { ...col, visible: !col.visible };
    });
    onChange(updated);
  };

  const handleLabelChange = (key, newLabel) => {
    const updated = columns.map((col) => {
      if (col.key !== key) return col;
      return { ...col, label: newLabel };
    });
    onChange(updated);
  };

  return (
    <div className="space-y-4">
      {/* Header & Status Indicator */}
      <div className="flex items-center justify-between bg-slate-50 p-3 rounded-lg border border-slate-200">
        <div>
          <h3 className="text-xs font-bold text-slate-800">Invoice Columns</h3>
          <p className="text-[11px] text-slate-500">
            Reorder positions and toggle visibility (Min: {MIN_VISIBLE_COLUMNS}, Max: {MAX_VISIBLE_COLUMNS})
          </p>
        </div>
        <div className="text-right">
          <span
            className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
              visibleCount >= MIN_VISIBLE_COLUMNS && visibleCount <= MAX_VISIBLE_COLUMNS
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-rose-50 text-rose-700 border border-rose-200'
            }`}
          >
            {visibleCount} of {columns.length} visible
          </span>
        </div>
      </div>

      {/* Sortable Column List */}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={columns.map((c) => c.key)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {columns.map((col) => (
              <SortableColumnItem
                key={col.key}
                col={col}
                onToggleVisibility={handleToggleVisibility}
                onLabelChange={handleLabelChange}
                canToggleOff={canToggleOff}
                canToggleOn={canToggleOn}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
