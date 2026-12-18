'use client';
import { useEffect, useState } from 'react';
import { Converter } from 'opencc-js/cn2t';

export default function ScriptSwitch() {
  const [traditional, set] = useState(false);
  useEffect(() => {
    try {
      set(localStorage.getItem('ziwei-script') === 'tw');
    } catch {}
  }, []);
  useEffect(() => {
    if (!traditional) return;
    const convert = Converter({ from: 'cn', to: 'tw' });
    // 保存原字串，避免繁简来回转换改变人名、古籍或一简多繁字。
    const originals = new WeakMap<Text, [string, string]>();
    function apply(node: Text, reset = false) {
      const old = originals.get(node);
      if (old && old[1] === node.data) {
        if (reset) node.data = old[0];
        return;
      }
      if (
        reset ||
        !/[\u3400-\u9fff]/.test(node.data) ||
        node.parentElement?.closest('script,style,code,pre,textarea,[translate=no],option:not([value])')
      )
        return;
      const value = convert(node.data);
      if (value !== node.data) {
        originals.set(node, [node.data, value]);
        node.data = value;
      }
    }
    function walk(root: Node, reset = false) {
      if (root instanceof Text) return apply(root, reset);
      const tree = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (tree.nextNode()) apply(tree.currentNode as Text, reset);
    }
    document.documentElement.lang = 'zh-Hant';
    walk(document.body);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'characterData') walk(record.target);
        else record.addedNodes.forEach((node) => walk(node));
      }
    });
    observer.observe(document.body, { characterData: true, childList: true, subtree: true });
    return () => {
      observer.disconnect();
      walk(document.body, true);
      document.documentElement.lang = 'zh-CN';
    };
  }, [traditional]);
  return (
    <button
      type="button"
      className="script-switch no-print"
      translate="no"
      title="切换简繁显示，输入与数据保留原文"
      onClick={() => {
        try {
          localStorage.setItem('ziwei-script', traditional ? 'cn' : 'tw');
        } catch {}
        set(!traditional);
      }}
    >
      {traditional ? '简体' : '繁體'}
    </button>
  );
}
