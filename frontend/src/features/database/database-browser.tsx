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
  onTrySampleQuery?: (tableName: string) => void;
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
  onTrySampleQuery,
  schemaDetails = {},
  tableRowCounts = {},
}: DatabaseBrowserProps) {
  const [search, setSearch] = useState("");
  const [selectedView, setSelectedView] = useState<"schema" | "sample" | "query">("schema");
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

  const selectedDescription = selectedName ? `${columns.length} columns in this table` : "Choose a table to inspect the data";
  const sampleQuery = selectedName ? `SELECT *\nFROM "${selectedName.replace(/"/g, '""')}"\nLIMIT 10;` : "SELECT * FROM customers LIMIT 10;";

  return <section className="database-browser database-atlas" id="database-browser" aria-labelledby="database-browser-title">
    <div className="atlas-layout">
      <div className="atlas-map" aria-label="Database schema map">
        <header className="atlas-map-header">
          <p className="eyebrow">Your practice dataset</p>
          <h3 id="database-browser-title">Explore the schema.</h3>
          <label className="atlas-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg><span className="sr-only">Search tables and columns</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tables or columns…" />{search && <button type="button" onClick={() => setSearch("")} aria-label="Clear search">×</button>}</label>
        </header>
        {visibleGroups.length ? visibleGroups.map((group) => <details className="atlas-group" key={group.id} open>
          <summary className="atlas-group-heading"><span className="atlas-group-name"><i aria-hidden="true">⌄</i><span className="atlas-group-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/></svg></span>{group.name}</span><span>{group.tables.length} {group.tables.length === 1 ? "table" : "tables"}</span></summary>
          <div className="atlas-tree-table-list">
            {group.tables.map((table) => {
              const tableColumns = schemaDetails[table] ?? [];
              const tableRowCount = tableRowCounts[table];
              const active = selectedTable === table;
              const related = relatedTables.has(table);
              return <article className={`atlas-table-card${active ? " is-selected" : ""}${related ? " is-related" : ""}`} key={table}>
                <button className="atlas-table-main" type="button" aria-expanded={active} aria-current={active ? "true" : undefined} onClick={() => onSelectTable(table)}>
                  <span className="atlas-tree-branch" aria-hidden="true" />
                  <span className="atlas-table-glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/></svg></span>
                  <span className="atlas-table-title">{table}</span>
                  <span className="atlas-table-meta">{tableRowCount === undefined ? "…" : tableRowCount.toLocaleString()} rows <i aria-hidden="true">·</i> {tableColumns.length || "…"} columns</span>
                  <span className="atlas-table-arrow" aria-hidden="true">⌄</span>
                </button>
                {active && <div className="atlas-tree-columns" aria-label={`${table} columns`}>
                  {tableColumns.map((column) => <div className="atlas-tree-column" key={column.name}>
                    <span className={column.primaryKey ? "is-key" : ""} aria-hidden="true">{column.primaryKey ? "⌑" : "·"}</span>
                    <code>{column.name}</code>
                    {column.primaryKey && <small>PK</small>}
                  </div>)}
                </div>}
              </article>;
            })}
          </div>
        </details>) : <div className="atlas-empty"><span aria-hidden="true">⌕</span><strong>No matching tables</strong><p>Try a table name or a column such as <code>customer_id</code>.</p></div>}
        <div className="atlas-map-footer"><span className="atlas-dataset-stats"><strong>{totalTables}</strong> tables <i aria-hidden="true"/><strong>{groups.length}</strong> groups</span><p className="atlas-join-note"><span aria-hidden="true">ⓘ</span> Join paths are inferred from matching key names.</p></div>
      </div>

      <aside className={`atlas-inspector${selectedTable ? " has-selection" : ""}`} aria-label="Selected table details" aria-live="polite">
        {!selectedTable ? <div className="atlas-inspector-empty"><span className="atlas-inspector-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 10h16M9 10v9m6-9v9"/></svg></span><p className="detail-label">Choose a table</p><h4>Your data, up close.</h4><p>Select any table card to see its schema and real sample rows.</p></div> : <>
          <header className="atlas-inspector-heading">
            <div className="atlas-inspector-title"><span className="atlas-table-glyph" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/></svg></span><div><p className="detail-label">Table</p><h4>{selectedName}</h4><p className="atlas-table-description">{selectedDescription}</p></div></div>
            <div className="atlas-inspector-count"><span className="atlas-count-chip"><svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/></svg><strong>{tableRowCounts[selectedName ?? ""] === undefined ? "…" : tableRowCounts[selectedName ?? ""].toLocaleString()}</strong> rows</span><span className="atlas-count-chip"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/></svg><strong>{columns.length}</strong> columns</span></div>
          </header>
          <div className="atlas-tabs" role="group" aria-label={`${selectedName} details`}>
            <button type="button" aria-pressed={selectedView === "schema"} onClick={() => setSelectedView("schema")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></svg>Schema</button>
            <button type="button" aria-pressed={selectedView === "sample"} onClick={() => setSelectedView("sample")}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11m6-11v11"/></svg>Sample Data</button>
            <button type="button" aria-pressed={selectedView === "query"} onClick={() => setSelectedView("query")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 8-4 4 4 4m8-8 4 4-4 4m-2-12-4 16"/></svg>Query</button>
          </div>
          {error ? <p className="table-message table-error">{error}</p> : loading && !preview ? <p className="atlas-loading"><i /> Loading the table profile…</p> : <>
            {selectedView === "schema" && <div className="atlas-schema-split">
              <section className="atlas-inspector-section" aria-labelledby="atlas-fields-title"><div className="atlas-section-heading"><h5 id="atlas-fields-title">Columns</h5><span>{columns.length} fields</span></div><div className="atlas-column-list atlas-column-table"><div className="atlas-column-table-head"><span>Column</span><span>Type</span><span>Constraints</span></div>{columns.map((column, index) => <div className="atlas-column-row" key={column.name} style={{ "--row-index": index } as CSSProperties}><span className={`atlas-column-type-icon${column.primaryKey ? " is-key" : ""}`} aria-hidden="true">{column.primaryKey ? <svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6-1 3 3"/></svg> : "·"}</span><span className="atlas-column-name">{column.name}</span><span className="atlas-column-type">{column.type || "ANY"}</span>{column.primaryKey ? <span className="atlas-pk-badge">PK</span> : <span className="atlas-constraint-empty">—</span>}</div>)}</div></section>
              <section className="atlas-inspector-section atlas-sample-section" aria-labelledby="atlas-samples-title"><div className="atlas-section-heading"><h5 id="atlas-samples-title">Sample rows</h5><span>{sampleRows.length}{preview?.truncated ? "+" : ""} shown</span></div>{sampleRows.length ? <div className="atlas-sample-wrap"><table className="result-table"><thead><tr>{sampleColumns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{sampleRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{displayValue(value)}</td>)}</tr>)}</tbody></table></div> : <p className="table-message">{loading ? "Loading sample rows…" : "This table has no sample rows."}</p>}</section>
            </div>}
            {selectedView === "sample" && <section className="atlas-inspector-section atlas-sample-section atlas-sample-expanded" aria-labelledby="atlas-samples-expanded-title"><div className="atlas-section-heading"><h5 id="atlas-samples-expanded-title">Sample rows</h5><span>{sampleRows.length}{preview?.truncated ? "+" : ""} shown</span></div>{sampleRows.length ? <div className="atlas-sample-wrap"><table className="result-table"><thead><tr>{sampleColumns.map((column, index) => <th key={`${column}-${index}`}>{column}</th>)}</tr></thead><tbody>{sampleRows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, columnIndex) => <td key={columnIndex}>{displayValue(value)}</td>)}</tr>)}</tbody></table></div> : <p className="table-message">{loading ? "Loading sample rows…" : "This table has no sample rows."}</p>}</section>}
            {selectedView === "query" && <div className="atlas-query-view">{selectedJoins.length > 0 && <section className="atlas-inspector-section atlas-join-section" aria-labelledby="atlas-join-title"><div className="atlas-section-heading"><h5 id="atlas-join-title">Possible joins</h5><span>inferred</span></div><div className="atlas-join-paths">{selectedJoins.map((join) => <button type="button" key={join.column} onClick={() => onSelectTable(join.table)}><code>{selectedName}.{join.column}</code><span aria-hidden="true">→</span><code>{join.table}.{join.targetColumn}</code><span className="atlas-open-link" aria-hidden="true">↗</span></button>)}</div></section>}<div className="atlas-sample-query"><div className="atlas-section-heading"><h5>Sample query</h5><span>SQLite</span></div><pre><code>{sampleQuery}</code></pre></div></div>}
          </>}
          {(onUseTable || onTrySampleQuery) && <div className="atlas-action-row">{onUseTable && <button className="atlas-use-table" type="button" onClick={() => onUseTable(selectedName ?? selectedTable)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10"/><path d="M5 5v14h14"/></svg>Insert at editor cursor</button>}{onTrySampleQuery && <button className="atlas-try-query" type="button" onClick={() => onTrySampleQuery(selectedName ?? selectedTable)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 5 12 7-12 7z"/></svg>Try a sample query</button>}</div>}
        </>}
      </aside>
    </div>
  </section>;
});
