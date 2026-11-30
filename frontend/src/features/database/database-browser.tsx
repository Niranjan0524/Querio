"use client";

import { memo, useMemo, useState, type CSSProperties } from "react";
import type { DatasetTableGroup } from "@/lib/content";
import type { DatabaseSchema, TablePreviewMessage } from "@/features/practice/sql-worker-protocol";

interface DatabaseBrowserProps {
  groups: DatasetTableGroup[];
  selectedTable: string | null;
  preview: TablePreviewMessage | null;
  loading: boolean;
  error: string | null;
  onSelectTable: (tableName: string) => void;
  onUseTable?: (tableName: string) => void;
  schemaDetails?: DatabaseSchema;
  tableRowCounts?: Record<string, number>;
}

interface LikelyJoin { column: string; table: string; targetColumn: string }

function displayValue(value: string | number | null) {
  return value === null ? "NULL" : String(value);
}

function tableNames(groups: DatasetTableGroup[]) {
  return groups.flatMap((group) => group.tables);
}

function getLikelyJoins(table: string, schema: DatabaseSchema, names: string[]): LikelyJoin[] {
  const tableLookup = new Map(names.map((name) => [name.toLowerCase(), name]));
  const joins: LikelyJoin[] = [];
  for (const column of schema[table] ?? []) {
    const match = column.name.match(/^(.+)_id$/i);
    if (!match) continue;
    const stem = match[1].toLowerCase();
    const candidates = [stem, `${stem}s`, stem.endsWith("s") ? stem.slice(0, -1) : stem];
    const targetTable = candidates.map((candidate) => tableLookup.get(candidate)).find((candidate) => candidate && candidate !== table);
    if (!targetTable) continue;
    const targetColumn = (schema[targetTable] ?? []).find((item) => item.primaryKey && item.name.toLowerCase() === column.name.toLowerCase());
    if (targetColumn) joins.push({ column: column.name, table: targetTable, targetColumn: targetColumn.name });
  }
  return joins;
}

export const DatabaseBrowser = memo(function DatabaseBrowser({
  groups,
  selectedTable,
  preview,
  loading,
  error,
  onSelectTable,
  onUseTable,
  schemaDetails = {},
  tableRowCounts = {},
}: DatabaseBrowserProps) {
  const [search, setSearch] = useState("");
  const allTables = useMemo(() => tableNames(groups), [groups]);
  const joinsByTable = useMemo(() => Object.fromEntries(allTables.map((table) => [table, getLikelyJoins(table, schemaDetails, allTables)])), [allTables, schemaDetails]);
  const visibleGroups = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return groups;
    return groups.map((group) => ({
      ...group,
      tables: group.tables.filter((table) => table.toLowerCase().includes(term) || (schemaDetails[table] ?? []).some((column) => column.name.toLowerCase().includes(term))),
    })).filter((group) => group.tables.length > 0);
  }, [groups, schemaDetails, search]);
  const selectedJoins = selectedTable ? joinsByTable[selectedTable] ?? [] : [];
  const relatedTables = useMemo(() => {
    if (!selectedTable) return new Set<string>();
    return new Set([
      ...selectedJoins.map((join) => join.table),
      ...Object.entries(joinsByTable).filter(([, joins]) => joins.some((join) => join.table === selectedTable)).map(([table]) => table),
    ]);
  }, [joinsByTable, selectedJoins, selectedTable]);
  const selectedName = preview?.tableName ?? selectedTable;
  const columns = selectedName ? schemaDetails[selectedName] ?? preview?.schemaColumns ?? [] : [];
  const sampleColumns = preview?.sampleColumns ?? [];
  const sampleRows = preview?.sampleRows ?? [];
  const totalTables = allTables.length;

  return <section className="database-browser database-atlas" id="database-browser" aria-labelledby="database-browser-title">
    <header className="atlas-header">
      <div className="atlas-heading-copy">
        <p className="eyebrow">Your practice dataset</p>
        <h3 id="database-browser-title">Explore the schema.</h3>
        <p className="atlas-subtitle">Pick a table to inspect its columns, sample data, and likely join paths.</p>
      </div>
      <div className="atlas-dataset-stats" aria-label={`${groups.length} data groups, ${totalTables} tables`}>
        <span><strong>{groups.length}</strong> groups</span><i aria-hidden="true" /><span><strong>{totalTables}</strong> tables</span>
      </div>
    </header>

    <div className="atlas-toolbar">
      <label className="atlas-search"><span aria-hidden="true">⌕</span><span className="sr-only">Search tables and columns</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tables or columns…" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search">×</button>}</label>
      <p><span className="atlas-live-dot" aria-hidden="true" />{selectedTable ? `Inspecting ${selectedTable}` : "Select a table to explore"}</p>
    </div>

    <div className="atlas-layout">
      <div className="atlas-map" aria-label="Database schema map">
        {visibleGroups.length ? visibleGroups.map((group) => <section className="atlas-group" key={group.id} aria-labelledby={`atlas-group-${group.id}`}>
          <header className="atlas-group-heading"><h4 id={`atlas-group-${group.id}`}>{group.name}</h4><span>{group.tables.length} {group.tables.length === 1 ? "table" : "tables"}</span></header>
          <div className="atlas-table-grid">
            {group.tables.map((table) => {
              const tableColumns = schemaDetails[table] ?? [];
              const tableRowCount = tableRowCounts[table];
              const joins = joinsByTable[table] ?? [];
              const active = selectedTable === table;
              const related = relatedTables.has(table);
              return <article className={`atlas-table-card${active ? " is-selected" : ""}${related ? " is-related" : ""}`} key={table}>
                <button className="atlas-table-main" type="button" aria-pressed={active} onClick={() => onSelectTable(table)}>
                  <span className="atlas-table-glyph" aria-hidden="true"><i /><i /><i /></span>
                  <span className="atlas-table-title">{table}</span>
                  <span className="atlas-table-arrow" aria-hidden="true">↗</span>
                  <span className="atlas-table-meta">{tableRowCount === undefined ? "…" : tableRowCount.toLocaleString()} rows <i aria-hidden="true">·</i> {tableColumns.length || "…"} columns</span>
                  <span className="atlas-column-preview">{tableColumns.slice(0, 3).map((column) => <span key={column.name} className={column.primaryKey ? "is-key" : ""}>{column.name}</span>)}{tableColumns.length > 3 && <span className="atlas-more-columns">+{tableColumns.length - 3}</span>}</span>
                </button>
                {joins.length > 0 && <div className="atlas-joins" aria-label={`Likely joins from ${table}`}>
                  {joins.slice(0, 2).map((join) => <button type="button" key={`${join.column}-${join.table}`} title={`${join.column} matches primary key ${join.table}.${join.targetColumn}`} onClick={() => onSelectTable(join.table)}>
                    <span>{join.column}</span><span aria-hidden="true">→</span><strong>{join.table}</strong>
                  </button>)}
                </div>}
              </article>;
            })}
          </div>
        </section>) : <div className="atlas-empty"><span aria-hidden="true">⌕</span><strong>No matching tables</strong><p>Try a table name or a column such as <code>customer_id</code>.</p></div>}
        <p className="atlas-join-note"><span aria-hidden="true">↳</span> Join paths are suggested from matching primary-key names; confirm them in the prompt.</p>
      </div>

      <aside className={`atlas-inspector${selectedTable ? " has-selection" : ""}`} aria-label="Selected table details" aria-live="polite">
        {!selectedTable ? <div className="atlas-inspector-empty"><span className="atlas-inspector-empty-icon" aria-hidden="true">⌘</span><p className="detail-label">Choose a table</p><h4>Your data, up close.</h4><p>Select any table card to see its schema and real sample rows.</p></div> : <>
          <header className="atlas-inspector-heading">
            <div className="atlas-inspector-title"><span className="atlas-table-glyph" aria-hidden="true"><i /><i /><i /></span><div><p className="detail-label">Table profile</p><h4>{selectedName}</h4></div></div>
            <div className="atlas-inspector-count"><strong>{tableRowCounts[selectedName ?? ""] === undefined ? "…" : tableRowCounts[selectedName ?? ""].toLocaleString()}</strong><span>rows</span></div>
          </header>
          {onUseTable && <div className="atlas-use-action"><button className="atlas-use-table" type="button" onClick={() => onUseTable(selectedName ?? selectedTable)}><span aria-hidden="true">↳</span> Insert at editor cursor</button><span>Place the caret in your SQL first.</span></div>}
          {error ? <p className="table-message table-error">{error}</p> : loading && !preview ? <p className="atlas-loading"><i /> Loading the table profile…</p> : <>
            <section className="atlas-inspector-section" aria-labelledby="atlas-fields-title">
              <div className="atlas-section-heading"><h5 id="atlas-fields-title">Columns</h5><span>{columns.length} fields</span></div>
              <div className="atlas-column-list">{columns.map((column, index) => <div className="atlas-column-row" key={column.name} style={{ "--row-index": index } as CSSProperties}>
                <span className="atlas-column-type-icon" aria-hidden="true">{column.primaryKey ? "⌑" : "·"}</span><span className="atlas-column-name">{column.name}</span><span className="atlas-column-type">{column.type || "ANY"}</span>{column.primaryKey && <span className="atlas-pk-badge">PK</span>}
              </div>)}</div>
            </section>
            {selectedJoins.length > 0 && <section className="atlas-inspector-section atlas-join-section" aria-labelledby="atlas-join-title">
              <div className="atlas-section-heading"><h5 id="atlas-join-title">Possible joins</h5><span>inferred</span></div>
              <div className="atlas-join-paths">{selectedJoins.map((join) => <button type="button" key={join.column} onClick={() => onSelectTable(join.table)}><code>{selectedName}.{join.column}</code><span aria-hidden="true">→</span><code>{join.table}.{join.targetColumn}</code><span className="atlas-open-link" aria-hidden="true">↗</span></button>)}</div>
            </section>}
            <section className="atlas-inspector-section atlas-sample-section" aria-labelledby="atlas-samples-title">
              <div className="atlas-section-heading"><h5 id="atlas-samples-title">Sample rows</h5><span>{sampleRows.length}{preview?.truncated ? "+" : ""} shown</span></div>
              {sampleRows.length ? <div className="atlas-sample-wrap"><table className="result-table"><thead><tr>{sampleColumns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{sampleRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{displayValue(value)}</td>)}</tr>)}</tbody></table></div> : <p className="table-message">{loading ? "Loading sample rows…" : "This table has no sample rows."}</p>}
            </section>
          </>}
        </>}
      </aside>
    </div>
  </section>;
});
