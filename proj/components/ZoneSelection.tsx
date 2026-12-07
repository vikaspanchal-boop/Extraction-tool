import React from 'react';

interface ZoneSelectionProps {
  zones: string[];
  selectedZone: string | null;
  onSelect: (zone: string) => void;
}

const ZoneSelection: React.FC<ZoneSelectionProps> = ({ zones, selectedZone, onSelect }) => {
  return (
    <div>
      <label htmlFor="zone-select" className="text-xl font-semibold text-slate-700">4. Select Zones</label>
      <p className="text-sm text-slate-600 mt-2 mb-4">
        Each extracted product will be duplicated for the number of zones selected. This also provides context to the AI for the extraction.
      </p>
      <div className="relative">
        <select
          id="zone-select"
          value={selectedZone || ''}
          onChange={(e) => onSelect(e.target.value)}
          className="w-full appearance-none px-4 py-3 bg-white border border-slate-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all duration-200"
          aria-label="Select number of zones for duplication"
        >
          <option value="" disabled>
            -- Select number of zones --
          </option>
          {zones.map((zone) => {
            const zoneNumber = parseInt(zone.replace('Zone ', ''), 10);
            const label = `${zoneNumber} Zone${zoneNumber > 1 ? 's' : ''}`;
            return (
              <option key={zone} value={zone}>
                {label}
              </option>
            );
          })}
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-700">
          <svg className="fill-current h-4 w-4" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path d="M9.293 12.95l.707.707L15.657 8l-1.414-1.414L10 10.828 5.757 6.586 4.343 8z"/></svg>
        </div>
      </div>
    </div>
  );
};

export default ZoneSelection;