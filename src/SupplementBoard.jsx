import { useEffect, useMemo, useState } from 'react';
import { parseSupplement } from './api/supplement';

const PRIORITY_CLASS = {
  高: 'high',
  中: 'medium',
  低: 'low',
};

function priorityOf(item) {
  return item.priority || item.priorityLevel || '';
}

function stageOf(item) {
  return item.testStage || item.stage || '';
}

function DetailRow({ item }) {
  const fields = [
    ['测试点', item.testPointName],
    ['测试内容', item.testContent],
    ['测试流程', item.testProcess],
    ['限制条件', item.condition],
    ['前置条件', item.preCondition],
  ].filter(([, value]) => value);

  const steps = Array.isArray(item.steps) ? item.steps : [];

  return (
    <div className="case-detail">
      <dl className="detail-fields">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {steps.length > 0 && (
        <table className="detail-steps">
          <thead>
            <tr>
              <th className="step-index">#</th>
              <th>步骤</th>
              <th>描述</th>
              <th>预期结果</th>
            </tr>
          </thead>
          <tbody>
            {steps.map((step, index) => (
              <tr key={`${step.name}-${index}`}>
                <td className="step-index">{index + 1}</td>
                <td>{step.name}</td>
                <td>{step.description}</td>
                <td>{step.stepExpectedResult}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function SupplementBoard({ text, phase }) {
  const { total, items } = useMemo(() => parseSupplement(text), [text]);
  const [selected, setSelected] = useState(() => new Set());
  const [expanded, setExpanded] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const generating = phase === 'supplementing';
  const finished = phase === 'done';
  const stopped = !generating && !finished && items.length > 0;

  useEffect(() => {
    setSelected((previous) => {
      const next = new Set();
      previous.forEach((index) => {
        if (index < items.length) next.add(index);
      });
      return next.size === previous.size ? previous : next;
    });
  }, [items.length]);

  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);
  const offset = (current - 1) * pageSize;
  const pageItems = items.slice(offset, offset + pageSize);

  const allOnPage =
    pageItems.length > 0 &&
    pageItems.every((_, index) => selected.has(offset + index));

  const toggleRow = (index) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const togglePage = () => {
    setSelected((previous) => {
      const next = new Set(previous);
      pageItems.forEach((_, index) => {
        const absolute = offset + index;
        if (allOnPage) next.delete(absolute);
        else next.add(absolute);
      });
      return next;
    });
  };

  const percent =
    total && total > 0
      ? Math.min(100, Math.round((items.length / total) * 100))
      : generating
        ? 12
        : items.length > 0
          ? 100
          : 0;

  const pill = generating ? '生成中' : finished ? '已完成' : stopped ? '已停止' : '待生成';

  return (
    <div className="case-board">
      <div className="case-board-top">
        <div className="gen-state">
          <span className="gen-label">用例生成状态</span>
          <span className={`gen-pill ${generating ? 'running' : finished ? 'done' : 'idle'}`}>
            {generating && <span className="status-dot" aria-hidden="true" />}
            {pill}
          </span>
        </div>

        <div className={`gen-meter ${generating ? 'running' : ''}`}>
          <div className="gen-meter-track">
            <span className="gen-meter-fill" style={{ width: `${percent}%` }} />
          </div>
          <span className="gen-meter-value">
            {total === null ? `${items.length}` : `${items.length}/${total}`}
          </span>
        </div>

        <div className="case-select">
          <span>已选 {selected.size} 条</span>
          <label className="select-all">
            <input
              type="checkbox"
              checked={items.length > 0 && selected.size === items.length}
              onChange={() => {
                if (selected.size === items.length) setSelected(new Set());
                else setSelected(new Set(items.map((_, index) => index)));
              }}
              disabled={items.length === 0}
            />
            <span>全选</span>
          </label>
        </div>
      </div>

      {items.length === 0 && generating && (
        <div className="case-skeleton" aria-hidden="true">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="case-skeleton-row">
              <span className="skeleton-check" />
              <span className="skeleton-bar" style={{ width: `${58 - row * 7}%` }} />
              <span className="skeleton-bar short" />
              <span className="skeleton-bar tiny" />
            </div>
          ))}
        </div>
      )}

      {items.length === 0 && !generating && finished && total === 0 && (
        <div className="case-empty">评审通过，无需补充用例</div>
      )}

      {items.length === 0 && !generating && !(finished && total === 0) && (
        <div className="case-empty">未解析到用例内容，可重新发起评审</div>
      )}

      {items.length > 0 && (
        <>
          <div className="case-table-wrap">
            <table className="case-table">
              <thead>
                <tr>
                  <th className="col-check">
                    <input
                      type="checkbox"
                      checked={allOnPage}
                      onChange={togglePage}
                      aria-label="全选本页"
                    />
                  </th>
                  <th>测试用例名称</th>
                  <th className="col-prop">用例性质</th>
                  <th className="col-prio">优先级</th>
                  <th className="col-stage">测试阶段</th>
                </tr>
              </thead>
              <tbody>
                {pageItems.map((item, index) => {
                  const absolute = offset + index;
                  const open = expanded === absolute;
                  const priority = priorityOf(item);
                  return [
                    <tr
                      key={`row-${absolute}`}
                      className={open ? 'case-row open' : 'case-row'}
                    >
                      <td className="col-check">
                        <input
                          type="checkbox"
                          checked={selected.has(absolute)}
                          onChange={() => toggleRow(absolute)}
                          aria-label={`选择 ${item.caseName || '用例'}`}
                        />
                      </td>
                      <td className="col-name">
                        <button
                          type="button"
                          className="case-name"
                          onClick={() => setExpanded(open ? null : absolute)}
                          aria-expanded={open}
                        >
                          <span>{item.caseName || '未命名用例'}</span>
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M4.5 6.5L8 10l3.5-3.5" />
                          </svg>
                        </button>
                      </td>
                      <td className="col-prop">
                        <span
                          className={
                            item.caseProperty === '反例' ? 'prop-tag neg' : 'prop-tag pos'
                          }
                        >
                          {item.caseProperty || '—'}
                        </span>
                      </td>
                      <td className="col-prio">
                        {priority ? (
                          <span className={`prio ${PRIORITY_CLASS[priority] || ''}`}>
                            {priority}
                          </span>
                        ) : (
                          <span className="cell-empty">—</span>
                        )}
                      </td>
                      <td className="col-stage">
                        {stageOf(item) || <span className="cell-empty">—</span>}
                      </td>
                    </tr>,
                    open ? (
                      <tr key={`detail-${absolute}`} className="case-row-detail">
                        <td colSpan={5}>
                          <DetailRow item={item} />
                        </td>
                      </tr>
                    ) : null,
                  ];
                })}
              </tbody>
            </table>
          </div>

          <div className="case-foot">
            <span className="case-total">共 {items.length} 条</span>

            <div className="case-pager">
              <button
                type="button"
                onClick={() => setPage(current - 1)}
                disabled={current <= 1}
                aria-label="上一页"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M9.5 4.5L6 8l3.5 3.5" />
                </svg>
              </button>
              {Array.from({ length: pageCount }, (_, index) => index + 1)
                .filter(
                  (number) =>
                    pageCount <= 5 ||
                    number === 1 ||
                    number === pageCount ||
                    Math.abs(number - current) <= 1,
                )
                .map((number, index, list) => [
                  index > 0 && number - list[index - 1] > 1 ? (
                    <span key={`gap-${number}`} className="pager-gap">
                      …
                    </span>
                  ) : null,
                  <button
                    key={`page-${number}`}
                    type="button"
                    className={number === current ? 'page active' : 'page'}
                    onClick={() => setPage(number)}
                  >
                    {number}
                  </button>,
                ])}
              <button
                type="button"
                onClick={() => setPage(current + 1)}
                disabled={current >= pageCount}
                aria-label="下一页"
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M6.5 4.5L10 8l-3.5 3.5" />
                </svg>
              </button>
            </div>

            <label className="page-size">
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(1);
                }}
              >
                {[10, 20, 50].map((size) => (
                  <option key={size} value={size}>
                    {size} 条/页
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
    </div>
  );
}
