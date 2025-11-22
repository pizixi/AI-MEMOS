chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create(
      {
        type: 'normal',
        title: chrome.i18n.getMessage("sendTo"),
        id: 'Memos-send-selection',
        contexts: ['selection']
      },
    )
    chrome.contextMenus.create(
      {
        type: 'normal',
        title: chrome.i18n.getMessage("sendLinkTo"),
        id: 'Memos-send-link',
        contexts: ['link', 'page']
      },
    )
    chrome.contextMenus.create(
      {
        type: 'normal',
        title: chrome.i18n.getMessage("sendImageTo"),
        id: 'Memos-send-image',
        contexts: ['image']
      },
    )
})
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    let tempCont=''
    switch(info.menuItemId){
      case 'Memos-send-selection':
        tempCont = info.selectionText + '\n'
        break
      case 'Memos-send-link':
        tempCont = (info.linkUrl || info.pageUrl) + '\n'
        break
      case 'Memos-send-image':
        tempCont = `![](${info.srcUrl})` + '\n'
        break
    }
    
    chrome.storage.sync.get({open_action: "save_text", open_content: ''}, async function(items) {
      if(items.open_action === 'upload_image') {
        alert(chrome.i18n.getMessage("picPending"));
      } else {
        // 先保存内容
        await chrome.storage.sync.set({open_action: "save_text", open_content: items.open_content + tempCont});
        
        // 尝试打开action popup
        try {
          await chrome.action.openPopup();
        } catch (error) {
          console.log('无法自动打开popup，可能需要用户手动点击插件图标:', error);
          // 设置徽章提示用户
          chrome.action.setBadgeText({text: '●'});
          chrome.action.setBadgeBackgroundColor({color: '#9333ea'});
        }
      }
    })
})

// 监听popup打开，清除徽章
chrome.action.onClicked.addListener(() => {
  chrome.action.setBadgeText({text: ''});
})

// 监听快捷键命令
chrome.commands.onCommand.addListener(async (command) => {
  console.log('=== 快捷键触发 ===');
  console.log('命令名称:', command);
  console.log('时间戳:', new Date().toISOString());
  
  // 处理直接打开扩展的命令
  if (command === 'open-extension') {
    console.log('执行: open-extension');
    try {
      await chrome.action.openPopup();
      console.log('✅ Popup已打开');
    } catch (error) {
      console.error('❌ 打开popup失败:', error);
      chrome.action.setBadgeText({text: '!'});
      chrome.action.setBadgeBackgroundColor({color: '#9333ea'});
    }
    return;
  }
  
  // 处理发送选中文本到Memos的命令
  if (command === 'send-to-memos') {
    console.log('执行: send-to-memos');
    
    try {
      // 获取当前活动标签页
      const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
      
      if (!tab) {
        console.error('❌ 未找到活动标签页');
        return;
      }
      
      console.log('📄 当前标签页 ID:', tab.id);
      console.log('📄 当前标签页 URL:', tab.url);
      
      // 检查是否是受限页面
      const restrictedUrls = ['chrome://', 'chrome-extension://', 'edge://', 'about:'];
      const isRestricted = restrictedUrls.some(prefix => tab.url.startsWith(prefix));
      
      if (isRestricted) {
        console.warn('⚠️ 当前页面不支持脚本注入，直接打开popup');
        try {
          await chrome.action.openPopup();
        } catch (error) {
          console.error('❌ 打开popup失败:', error);
        }
        return;
      }
      
      // 执行脚本获取选中的文本
      console.log('🔍 开始获取选中文本...');
      try {
        const results = await chrome.scripting.executeScript({
          target: {tabId: tab.id},
          func: () => window.getSelection().toString()
        });
        
        console.log('📊 脚本执行结果:', results);
        const selectedText = results[0]?.result;
        console.log('📝 选中的文本:', selectedText ? `"${selectedText}"` : '(无)');
        
        if (selectedText && selectedText.trim()) {
          // 保存选中的文本
          console.log('💾 保存文本到storage...');
          const items = await chrome.storage.sync.get({open_action: "save_text", open_content: ''});
          
          await chrome.storage.sync.set({
            open_action: "save_text", 
            open_content: items.open_content + selectedText + '\n'
          });
          
          console.log('✅ 文本已保存');
          
          // 尝试打开popup
          try {
            await chrome.action.openPopup();
            console.log('✅ Popup已打开');
          } catch (error) {
            console.warn('⚠️ 无法自动打开popup，显示徽章');
            chrome.action.setBadgeText({text: '●'});
            chrome.action.setBadgeBackgroundColor({color: '#9333ea'});
          }
        } else {
          console.log('ℹ️ 没有选中文本，直接打开popup');
          try {
            await chrome.action.openPopup();
            console.log('✅ Popup已打开');
          } catch (error) {
            console.error('❌ 打开popup失败:', error);
          }
        }
      } catch (scriptError) {
        console.error('❌ 执行脚本失败:', scriptError);
        console.error('错误详情:', scriptError.message);
        // 脚本执行失败时也尝试打开popup
        try {
          await chrome.action.openPopup();
          console.log('✅ 脚本失败后成功打开popup');
        } catch (error) {
          console.error('❌ 脚本失败后也无法打开popup:', error);
        }
      }
    } catch (error) {
      console.error('❌ 快捷键处理失败:', error);
      console.error('错误堆栈:', error.stack);
    }
  }
  
  console.log('=== 快捷键处理结束 ===\n');
});

// 监听器注册确认
console.log('✅ Background Service Worker 已启动');
console.log('✅ 快捷键监听器已注册');
console.log('时间:', new Date().toISOString());